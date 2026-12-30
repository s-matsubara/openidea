use super::*;
use ide_vcs::ChangeKind;

type Setup = (PathBuf, Option<String>, Option<String>, Option<String>, worktree::CheckoutSnapshot);

pub(super) fn setup(s: &JjState) -> Setup {
    (
        s.workspace_root.0.clone(),
        None,
        Some(s.workspace_name.clone()),
        Some(s.base_commit_id.clone()),
        Default::default(),
    )
}

pub(super) fn grouped(state: &JjState) -> IdeResult<AgentChanges> {
    let uncommitted = changes(state, false)?;
    let mut commits = vec![];
    if let Some(first) = state.owned_change_ids.first() {
        let root = &state.workspace_root.0;
        let repo = open(root)?;
        let template = r#"json({"id" => commit_id, "change" => change_id, "message" => description, "parent" => parents.map(|p| p.commit_id()), "time" => author.timestamp().format("%s%3f")}) ++ "\n""#;
        let history = run(root, &["log", "-r", &format!("{first}::@"), "--no-graph", "-T", template])?;
        #[derive(serde::Deserialize)]
        struct Entry {
            id: String,
            change: String,
            message: String,
            parent: Vec<String>,
            time: String,
        }
        for line in history.lines() {
            let Entry { id, change, message, parent, time } =
                serde_json::from_str(line).map_err(|e| IdeError::invalid(e.to_string()))?;
            let stats = repo.jj_history_line_stats(&id)?;
            let files = repo
                .jj_history_files(&id)?
                .into_iter()
                .map(|file| {
                    let stat = stats.iter().find(|s| s.path == file.rel_path);
                    AgentChange {
                        read_only: true,
                        path: file.path,
                        rel_path: file.rel_path,
                        kind: file.unstaged.or(file.staged).unwrap_or(ChangeKind::Modified),
                        old_path: file.renamed_from,
                        added: stat.map_or(0, |s| s.added),
                        removed: stat.map_or(0, |s| s.removed),
                        repo: None,
                    }
                })
                .collect();
            commits.push(AgentCommit {
                id,
                short_id: change.chars().take(12).collect(),
                summary: message.lines().next().unwrap_or_default().into(),
                message,
                time_ms: time.parse().map_err(|_| IdeError::invalid("Invalid Jujutsu timestamp"))?,
                parent: parent.into_iter().next(),
                files,
            });
        }
    }
    // jj restores the recorded workspace snapshot, never Git HEAD.
    let from_start = uncommitted.iter().map(|file| file.rel_path.clone()).collect();
    Ok(AgentChanges { uncommitted, commits, from_start, drops_earlier_edits: Vec::new() })
}

fn open(root: &Path) -> IdeResult<Repo> {
    let repo = Repo::discover(root)?.ok_or_else(|| IdeError::invalid("Missing repository"))?;
    repo.set_execution_allowed(true);
    Ok(repo)
}

pub(super) fn run(root: &Path, args: &[&str]) -> IdeResult<String> {
    open(root).and_then(|repo| repo.jj_workspace_command(args)).map_err(|mut error| {
        error.message = format!("jj {} ({}): {}", args.first().unwrap_or(&""), root.display(), error.message);
        error
    })
}

pub(super) fn revision(root: &Path, rev: &str) -> IdeResult<String> {
    open(root)?.jj_resolve_revision(rev)
}

pub(super) fn verify(s: &JjState) -> IdeResult<()> {
    open(&s.repo_root.0)?.jj_verify_workspace(&s.workspace_name, &s.workspace_root.0)?;
    run(&s.workspace_root.0, &["status"])?;
    Ok(())
}

pub(super) fn create(root: &Path, dir: &Path, id: &str, base: &str, reuse: Option<&Path>) -> IdeResult<JjState> {
    let repo = open(root)?;
    let lock = worktree::repo_worktree_lock(repo.root());
    let _guard = lock.lock();
    let name = format!("agent-{id}");
    let (path, name) = if let Some(path) = reuse {
        let path = path.canonicalize()?;
        let row = repo
            .jj_workspaces()?
            .into_iter()
            .find(|w| !w.current && w.path.as_ref() == Some(&path))
            .ok_or_else(|| IdeError::invalid("Unknown secondary workspace"))?;
        (path, row.name)
    } else {
        std::fs::create_dir_all(dir)?;
        let path = dir.canonicalize()?.join(&name);
        let marker = dir.join(format!("{name}.owner"));
        let expected = format!("{}\n{id}\n{base}", repo.root().display());
        if marker.try_exists()? {
            if std::fs::read_to_string(&marker)? != expected {
                return Err(IdeError::invalid("Workspace ownership changed"));
            }
        } else {
            if path.try_exists()? {
                return Err(IdeError::invalid("Workspace path already in use"));
            }
            std::fs::write(&marker, expected)?;
        }
        if !path.try_exists()? {
            repo.jj_add_workspace(&name, &path, base)?;
        }
        (path, name)
    };
    let row = repo.jj_verify_workspace(&name, &path)?;
    let start = revision(&path, "@")?;
    Ok(JjState {
        repo_root: IpcPath(repo.root().to_owned()),
        workspace_name: name,
        workspace_root: IpcPath(path),
        owner_task_id: reuse.is_none().then(|| id.to_owned()),
        base_commit_id: base.to_owned(),
        task_start: start,
        turn_start: None,
        owned_change_ids: if reuse.is_none() { vec![row.change_id] } else { vec![] },
        adoption: None,
    })
}

fn baseline(s: &JjState, turn: bool) -> &str {
    if turn { s.turn_start.as_deref().unwrap_or(&s.task_start) } else { &s.task_start }
}

fn filespec(path: &str) -> IdeResult<String> {
    if path.is_empty() || Path::new(path).components().any(|c| !matches!(c, std::path::Component::Normal(_))) {
        return Err(IdeError::invalid("Invalid task path"));
    }
    Ok(format!("root-file:{}", serde_json::to_string(path).unwrap()))
}

pub(super) fn read(s: &JjState, turn: bool, path: &str) -> IdeResult<Option<String>> {
    let spec = filespec(path)?;
    let root = &s.workspace_root.0;
    let start = baseline(s, turn);
    if run(root, &["file", "list", "-r", start, "--", &spec])?.is_empty() {
        return Ok(None);
    }
    run(root, &["file", "show", "-r", start, "--", &spec]).map(Some)
}

pub(super) fn changes(s: &JjState, turn: bool) -> IdeResult<Vec<AgentChange>> {
    verify(s)?;
    let root = &s.workspace_root.0;
    let paths = run(root, &["diff", "--from", baseline(s, turn), "--name-only"])?;
    paths
        .lines()
        .map(|rel| {
            let path = root.join(rel);
            let old = read(s, turn, rel)?;
            let new = match std::fs::symlink_metadata(&path) {
                Ok(m) if m.is_file() => Some(std::fs::read(&path)?),
                Ok(_) => Some(vec![]),
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
                Err(e) => return Err(e.into()),
            };
            let kind = if old.is_none() {
                ChangeKind::Added
            } else if new.is_none() {
                ChangeKind::Deleted
            } else {
                ChangeKind::Modified
            };
            let (added, removed) = worktree::line_stats(old.as_deref().map(str::as_bytes), new.as_deref());
            Ok(AgentChange {
                read_only: false,
                path: IpcPath(path),
                rel_path: rel.into(),
                kind,
                added,
                removed,
                old_path: None,
                repo: None,
            })
        })
        .collect()
}

fn copy_files(root: &Path, source: &str, paths: &[String]) -> IdeResult<()> {
    if paths.is_empty() {
        return Err(IdeError::invalid("No files selected"));
    }
    let specs = paths.iter().map(|p| filespec(p)).collect::<IdeResult<Vec<_>>>()?;
    let mut args = vec!["restore", "--from", source, "--"];
    args.extend(specs.iter().map(String::as_str));
    run(root, &args)?;
    Ok(())
}

fn selected(s: &JjState, turn: bool, selected: Option<&[String]>) -> IdeResult<Vec<String>> {
    Ok(changes(s, turn)?
        .into_iter()
        .map(|c| c.rel_path)
        .filter(|p| selected.is_none_or(|paths| paths.contains(p)))
        .collect())
}

pub(super) fn restore(s: &JjState, turn: bool, paths: Option<Vec<String>>) -> IdeResult<()> {
    let tip = revision(&s.workspace_root.0, "@")?;
    let files = selected(s, turn, paths.as_deref())?;
    if revision(&s.workspace_root.0, "@")? != tip {
        return Err(IdeError::invalid("Workspace changed"));
    }
    copy_files(&s.workspace_root.0, baseline(s, turn), &files)
}

fn change(root: &Path, rev: &str) -> IdeResult<String> {
    run(root, &["log", "--no-graph", "-r", rev, "-T", "change_id"])
}

fn ensure_private(state: &JjState, first: &str, tip: &str, allow_checkout: bool) -> IdeResult<()> {
    let root = &state.repo_root.0;
    let range = format!("{first}::{tip}");
    let extra = if allow_checkout { " | @" } else { "" };
    let forbidden = format!(
        "({first}:: ~ ({range}{extra})) | (({range}{extra}) & (bookmarks() | remote_bookmarks() | tags() | immutable() | conflicts()))"
    );
    let log = |query: &str| run(root, &["log", "-r", query, "--no-graph", "-T", "commit_id ++ \"\\n\""]);
    let series = log(&range)?;
    if series.is_empty()
        || !log(&forbidden)?.is_empty()
        || open(root)?
            .jj_workspaces()?
            .iter()
            .any(|row| row.name != state.workspace_name && series.lines().any(|id| id == row.commit_id))
    {
        return Err(IdeError::invalid("The change series is shared, conflicted or no longer belongs to this task"));
    }
    Ok(())
}

pub(super) fn adopt(s: &mut JjState, paths: Option<Vec<String>>) -> IdeResult<AgentAcceptOutcome> {
    let lock = worktree::repo_worktree_lock(&s.repo_root.0);
    let _guard = lock.lock();
    if s.adoption.is_some() {
        return Err(IdeError::invalid("Already accepted"));
    }
    let root = &s.repo_root.0;
    let src = &s.workspace_root.0;
    verify(s)?;
    let adopted_parent = revision(root, "@")?;
    let original_tip = revision(src, "@")?;
    let files = selected(s, false, paths.as_deref())?;
    if files.is_empty() {
        return Err(IdeError::invalid("No files to accept"));
    }
    let original_parent = match s.owned_change_ids.first() {
        Some(first) => revision(src, &format!("{first}-"))?,
        None => s.task_start.clone(),
    };
    let overlaps = run(root, &["diff", "--from", &s.base_commit_id, "--name-only"])?;
    if overlaps.lines().any(|p| files.iter().any(|f| f == p)) {
        return Err(IdeError::invalid("Overlapping local edits"));
    }
    if revision(root, "@")? != adopted_parent || revision(src, "@")? != original_tip {
        return Err(IdeError::invalid("Workspace changed during review"));
    }
    let adopted_tip = if paths.is_some() {
        run(root, &["new", &adopted_parent])?;
        let pending = revision(root, "@")?;
        if let Err(error) = copy_files(root, &original_tip, &files) {
            if revision(root, "@")? == pending {
                run(root, &["edit", &adopted_parent])?;
            }
            return Err(error);
        }
        revision(root, "@")?
    } else {
        let first = s.owned_change_ids.first().ok_or_else(|| IdeError::invalid("Cannot move a shared workspace"))?;
        ensure_private(s, first, &original_tip, false)?;
        if original_parent != adopted_parent {
            run(src, &["rebase", "-r", &format!("{first}::@"), "-d", &adopted_parent])?;
        }
        revision(src, "@")?
    };
    if let Err(error) = run(root, &["new", &adopted_tip]) {
        if paths.is_some() && revision(root, "@")? == adopted_tip {
            run(root, &["edit", &adopted_parent])?;
        } else if paths.is_none() && original_parent != adopted_parent && revision(src, "@")? == adopted_tip {
            let first = &s.owned_change_ids[0];
            ensure_private(s, first, &adopted_tip, false)?;
            run(src, &["rebase", "-r", &format!("{first}::@"), "-d", &original_parent])?;
        }
        return Err(error);
    }
    s.adoption = Some(JjAdoption {
        original_parent,
        original_tip,
        adopted_parent,
        adopted_tip,
        change_ids: vec![change(root, "@")?],
        paths,
    });
    Ok(AgentAcceptOutcome { accepted: files, skipped: vec![] })
}

pub(super) fn undo(s: &mut JjState) -> IdeResult<AgentAcceptOutcome> {
    let lock = worktree::repo_worktree_lock(&s.repo_root.0);
    let _guard = lock.lock();
    verify(s)?;
    let a = s.adoption.as_ref().ok_or_else(|| IdeError::invalid("No accepted change"))?;
    let root = &s.repo_root.0;
    if revision(root, "@-")? != a.adopted_tip
        || !run(root, &["diff", "--name-only"])?.is_empty()
        || !a.change_ids.contains(&change(root, "@")?)
    {
        return Err(IdeError::invalid("Checkout changed after adoption"));
    }
    if a.paths.is_some() {
        ensure_private(s, &a.adopted_tip, &a.adopted_tip, true)?;
    } else {
        if revision(&s.workspace_root.0, "@")? != a.adopted_tip {
            return Err(IdeError::invalid("Task changed since adoption"));
        }
        let first = s.owned_change_ids.first().ok_or_else(|| IdeError::invalid("Missing task series"))?;
        ensure_private(s, first, &a.adopted_tip, true)?;
    }
    run(root, &["edit", &a.adopted_parent])?;
    let reverted = if a.paths.is_some() {
        run(root, &["abandon", &a.adopted_tip])
    } else if a.original_parent != a.adopted_parent {
        let first = &s.owned_change_ids[0];
        run(&s.workspace_root.0, &["rebase", "-r", &format!("{first}::@"), "-d", &a.original_parent])
    } else {
        Ok(String::new())
    };
    if let Err(error) = reverted {
        if revision(root, "@")? == a.adopted_parent && revision(root, &a.adopted_tip)? == a.adopted_tip {
            run(root, &["new", &a.adopted_tip])?;
        }
        return Err(error);
    }
    s.adoption = None;
    Ok(AgentAcceptOutcome { accepted: vec![], skipped: vec![] })
}

pub(super) fn remove(s: &JjState, id: &str, discard: bool) -> IdeResult<()> {
    let lock = worktree::repo_worktree_lock(&s.repo_root.0);
    let _guard = lock.lock();
    if s.owner_task_id.as_deref() != Some(id) || s.workspace_name != format!("agent-{id}") {
        return Err(IdeError::invalid("Workspace is not owned by this task"));
    }
    verify(s)?;
    let repo = open(&s.repo_root.0)?;
    let row = repo.jj_verify_workspace(&s.workspace_name, &s.workspace_root.0)?;
    if discard
        && (s.adoption.is_some()
            || !s.owned_change_ids.contains(&row.change_id)
            || !run(
                repo.root(),
                &[
                    "log",
                    "-r",
                    &format!("{}+ | ({} & (bookmarks() | remote_bookmarks() | tags()))", row.commit_id, row.commit_id),
                    "--no-graph",
                    "-T",
                    "commit_id",
                ],
            )?
            .is_empty())
    {
        return Err(IdeError::invalid("Cannot discard shared or adopted changes"));
    }
    if discard {
        ensure_private(s, &row.commit_id, &row.commit_id, false)?;
    }
    if revision(&s.workspace_root.0, "@")? != row.commit_id {
        return Err(IdeError::invalid("Concurrent edit"));
    }
    repo.jj_remove_workspace(&row)?;
    if discard && revision(repo.root(), &row.change_id)? == row.commit_id {
        ensure_private(s, &row.commit_id, &row.commit_id, false)?;
        run(repo.root(), &["abandon", &row.commit_id])?;
    }
    Ok(())
}
