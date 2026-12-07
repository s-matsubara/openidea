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
