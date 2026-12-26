//! Shared backend identity and capabilities must never expose a colocated jj index as Git.
use ide_vcs::{Backend, Repo, VcsKind};
use std::{path::Path, process::Command};

fn run(exe: &str, root: &Path, args: &[&str]) {
    let out = Command::new(exe).current_dir(root).args(args).output().unwrap();
    assert!(out.status.success(), "{}", String::from_utf8_lossy(&out.stderr));
}

#[test]
fn shared_backend_preserves_jj_reads_and_rejects_git_index_writes() {
    let Some(exe) = ide_vcs::detected_jj_executable() else {
        eprintln!("skipped: install jj or set OPENIDEA_JJ");
        return;
    };
    let exe = exe.to_string_lossy();
    let dir = tempfile::tempdir().unwrap();
    run(&exe, dir.path(), &["git", "init", "--colocate"]);
    let repo = Repo::discover(dir.path()).unwrap().unwrap();
    repo.set_execution_allowed(true);
    let file = repo.root().join("a.txt");
    std::fs::write(&file, "hello\n").unwrap();
    let backend: &dyn Backend = &repo;
    assert_eq!(backend.kind(), VcsKind::Jj);
    assert!(backend.as_git().is_none());
    assert!(repo.require_git().is_err());
    assert!(backend.status().unwrap().iter().any(|s| &*s.path == file.as_path()));
    assert!(!backend.line_hunks(&file, "hello\n", false, encoding_rs::UTF_8.into()).unwrap().is_empty());
    assert!(backend.line_hunks(&file, "hello\n", true, encoding_rs::UTF_8.into()).is_err());
    assert!(backend.stage(std::slice::from_ref(&file)).is_err());
    assert!(backend.unstage(std::slice::from_ref(&file)).is_err());
    assert!(repo.stage_without_content(std::slice::from_ref(&file)).is_err());
    assert!(repo.restore_unstaged(std::slice::from_ref(&file)).is_err());
    assert!(backend.discard(std::slice::from_ref(&file)).is_err());
    let snapshot = repo.jj_working_copy().unwrap();
    assert_eq!(repo.jj_file_diff(&file, &snapshot.commit_id).unwrap().after, "hello\n");
    backend.files_deleted(std::slice::from_ref(&file)).unwrap();
    assert_eq!(std::fs::read_to_string(&file).unwrap(), "hello\n");
    assert!(repo.jj_history(None, 20).is_ok());
}

#[test]
fn ordinary_git_and_unversioned_discovery_keep_their_capabilities() {
    let dir = tempfile::tempdir().unwrap();
    assert!(Repo::discover(dir.path()).unwrap().is_none());
    run("git", dir.path(), &["init", "--quiet"]);
    let repo = Repo::discover(dir.path()).unwrap().unwrap();
    repo.set_execution_allowed(true);
    let backend: &dyn Backend = &repo;
    assert_eq!(backend.kind(), VcsKind::Git);
    assert!(backend.as_git().is_some());
    let file = repo.root().join("a.txt");
    std::fs::write(&file, "hello\n").unwrap();
    backend.stage(std::slice::from_ref(&file)).unwrap();
    assert!(backend.status().unwrap().iter().any(|s| s.staged.is_some()));
}

#[test]
fn git_branch_creation_rejects_colocated_jj_before_switching_head() {
    let Some(exe) = ide_vcs::detected_jj_executable() else {
        eprintln!("skipped: install jj or set OPENIDEA_JJ");
        return;
    };
    let exe = exe.to_string_lossy();
    let dir = tempfile::tempdir().unwrap();
    run(&exe, dir.path(), &["git", "init", "--colocate"]);
    run(&exe, dir.path(), &["config", "set", "--repo", "user.name", "Test"]);
    run(&exe, dir.path(), &["config", "set", "--repo", "user.email", "17187820+s-matsubara@users.noreply.github.com"]);
    run(&exe, dir.path(), &["config", "set", "--repo", "signing.behavior", "drop"]);
    std::fs::write(dir.path().join("a.txt"), "initial\n").unwrap();
    run(&exe, dir.path(), &["commit", "-m", "initial"]);
    let repo = Repo::discover(dir.path()).unwrap().unwrap();
    repo.set_execution_allowed(true);
    let head = std::fs::read(dir.path().join(".git/HEAD")).unwrap();
    for create in [false, true] {
        let error = repo.checkout_with("must-not-exist", create, &ide_vcs::CheckoutOptions::default()).unwrap_err();
        assert!(error.message.contains("Git operations are disabled"), "{error:?}");
        assert_eq!(std::fs::read(dir.path().join(".git/HEAD")).unwrap(), head);
        assert!(!dir.path().join(".git/refs/heads/must-not-exist").exists());
    }
}

#[test]
fn nested_discovery_keeps_real_jj_and_git_roots() {
    let Some(exe) = ide_vcs::detected_jj_executable() else {
        eprintln!("skipped: install jj or set OPENIDEA_JJ");
        return;
    };
    let exe = exe.to_string_lossy();
    let temp = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(temp.path()).unwrap();
    run(&exe, &root, &["git", "init", "--colocate"]);
    let git = root.join("nested-git");
    let jj = root.join("nested-jj");
    std::fs::create_dir(&git).unwrap();
    std::fs::create_dir(&jj).unwrap();
    run("git", &git, &["init", "--quiet"]);
    run(&exe, &jj, &["git", "init", "--colocate"]);
    for repos in [
        ide_vcs::Repos::discover(&root, &|_| false).unwrap(),
        ide_vcs::Repos::discover_unignored(&root, &|_| false).unwrap(),
    ] {
        assert_eq!(repos.all().len(), 3);
        assert_eq!(repos.at_root(&root).unwrap().kind(), VcsKind::Jj);
        assert_eq!(repos.at_root(&git).unwrap().kind(), VcsKind::Git);
        assert_eq!(repos.at_root(&jj).unwrap().kind(), VcsKind::Jj);
        assert_eq!(repos.for_path(&jj).unwrap().kind(), VcsKind::Jj);
        let filtered = repos.with_git_enabled(false, &root);
        assert_eq!(filtered.all().len(), 2);
        assert!(filtered.all().iter().all(|r| r.kind() == VcsKind::Jj));
    }
}

#[test]
fn jj_annotation_maps_lone_carriage_returns_and_unsaved_editor_lines() {
    let Some(exe) = ide_vcs::detected_jj_executable() else {
        eprintln!("skipped: install jj or set OPENIDEA_JJ");
        return;
    };
    let exe = exe.to_string_lossy();
    let temp = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(temp.path()).unwrap();
    run(&exe, &root, &["git", "init", "--colocate"]);
    run(&exe, &root, &["config", "set", "--repo", "user.name", "Test"]);
    run(&exe, &root, &["config", "set", "--repo", "user.email", "17187820+s-matsubara@users.noreply.github.com"]);
    run(&exe, &root, &["config", "set", "--repo", "signing.behavior", "drop"]);
    let file = root.join("lines.txt");
    let base = "one\rtwo\r\nthree\rfour\n";
    std::fs::write(&file, base).unwrap();
    run(&exe, &root, &["commit", "-m", "initial"]);
    let output = Command::new(exe.as_ref())
        .current_dir(&root)
        .args(["log", "-r", "@-", "--no-graph", "-T", "commit_id"])
        .output()
        .unwrap();
    assert!(output.status.success());
    let commit = String::from_utf8(output.stdout).unwrap();
    let commit = commit.trim();
    let repo = Repo::discover(&root).unwrap().unwrap();
    repo.set_execution_allowed(true);
    let lines = repo.jj_annotate(&file, commit, base).unwrap();
    assert_eq!(lines.len(), 4);
    assert!(lines.iter().all(|line| line.commit == commit));
    let edited = repo.jj_annotate(&file, commit, "one\nedited\nthree\nfour\n").unwrap();
    assert_eq!(edited.len(), 4);
    assert!(edited[1].commit.bytes().all(|b| b == b'0'));
    for i in [0, 2, 3] {
        assert_eq!(edited[i].commit, commit);
    }
}
