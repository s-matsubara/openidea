use super::*;
use crate::jj_workspace::*;

fn project() -> (tempfile::TempDir, PathBuf) {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path().canonicalize().unwrap().join("root");
    assert!(std::process::Command::new("jj").args(["git", "init"]).arg(&root).status().unwrap().success());
    run(&root, &["config", "set", "--repo", "signing.behavior", "drop"]).unwrap();
    std::fs::write(root.join("base"), "initial").unwrap();
    (temp, root)
}

fn start(root: &Path, id: &str) -> JjState {
    create(root, &root.with_file_name("agents"), id, &revision(root, "@").unwrap(), None).unwrap()
}

#[test]
fn agent_jj_two_attempts() {
    let (_temp, root) = project();
    let a = start(&root, "one");
    let b = start(&root, "two");
    assert_eq!(a.base_commit_id, b.base_commit_id);
    assert_ne!(a.workspace_root, b.workspace_root);
    assert_eq!(std::fs::read_to_string(a.workspace_root.0.join("base")).unwrap(), "initial");
}

#[test]
fn agent_jj_retry() {
    let (_temp, root) = project();
    let a = start(&root, "one");
    assert_eq!(a.workspace_root, start(&root, "one").workspace_root);
    assert!(create(&root, &root.with_file_name("agents"), "bad", "missing", None).is_err());
    verify(&a).unwrap();
}

#[test]
fn agent_jj_review() {
    let (_temp, root) = project();
    let a = start(&root, "one");
    std::fs::write(a.workspace_root.0.join("file"), "edit").unwrap();
    assert_eq!(changes(&a, false).unwrap()[0].rel_path, "file");
    restore(&a, false, None).unwrap();
    assert!(!a.workspace_root.0.join("file").exists());
}

#[test]
fn agent_jj_full() {
    let (_temp, root) = project();
    let mut a = start(&root, "one");
    std::fs::write(a.workspace_root.0.join("file"), "edit").unwrap();
    let id = run(&a.workspace_root.0, &["log", "--no-graph", "-r", "@", "-T", "change_id"]).unwrap();
    adopt(&mut a, None).unwrap();
    assert_eq!(run(&root, &["log", "--no-graph", "-r", "@-", "-T", "change_id"]).unwrap(), id);
    undo(&mut a).unwrap();
    assert!(!root.join("file").exists());
}

#[test]
fn agent_jj_partial() {
    let (_temp, root) = project();
    let mut a = start(&root, "one");
    for name in ["file", "skip"] {
        std::fs::write(a.workspace_root.0.join(name), "edit").unwrap();
    }
    adopt(&mut a, Some(vec!["file".into()])).unwrap();
    assert!(root.join("file").exists());
    assert!(!root.join("skip").exists());
    std::fs::write(root.join("file"), "later").unwrap();
    assert!(undo(&mut a).is_err());
}

#[test]
fn agent_jj_history() {
    let (_temp, root) = project();
    let task = start(&root, "history");
    std::fs::write(task.workspace_root.0.join("file"), "edit").unwrap();
    let history = grouped(&task).unwrap();
    let tip = &history.commits[0];
    assert!(tip.time_ms > 0.);
    assert_eq!(tip.files[0].rel_path, "file");
    assert_eq!(tip.parent.as_ref(), Some(&task.base_commit_id));
}

#[test]
fn agent_jj_shared() {
    let (_temp, root) = project();
    let mut task = start(&root, "shared");
    std::fs::write(task.workspace_root.0.join("file"), "edit").unwrap();
    run(&task.workspace_root.0, &["bookmark", "create", "shared"]).unwrap();
    assert!(adopt(&mut task, None).is_err());
    assert!(remove(&task, "shared", true).is_err());
    verify(&task).unwrap();
}

#[test]
fn agent_jj_discard_snapshots_last_edit() {
    let (_temp, root) = project();
    let task = start(&root, "discard");
    std::fs::write(task.workspace_root.0.join("file"), "unsnapshotted").unwrap();
    remove(&task, "discard", true).unwrap();
    assert!(revision(&root, &task.owned_change_ids[0]).is_err());
    assert!(!task.workspace_root.0.exists());
}

#[tokio::test(flavor = "multi_thread")]
async fn agent_jj_batch_accept_restart_and_undo() {
    let (temp, root) = project();
    let mgr = manager(temp.path(), Arc::default());
    let batch = mgr
        .create_batch(NewAgentBatch {
            prompt: text("Compare two attempts"),
            project_root: Some(IpcPath(root.clone())),
            isolation: Isolation::JjWorkspace,
            targets: vec![
                NewAgentBatchTarget { provider: "claude".into(), ..Default::default() },
                NewAgentBatchTarget { provider: "codex".into(), ..Default::default() },
            ],
            idle: true,
            ..Default::default()
        })
        .await
        .unwrap();
    assert_eq!(batch.tasks.len(), 2);
    let (a, b) = (&batch.tasks[0], &batch.tasks[1]);
    assert_eq!(a.base_commit, b.base_commit);
    assert_ne!(a.cwd, b.cwd);
    std::fs::write(a.cwd.0.join("file"), "attempt a").unwrap();
    std::fs::write(b.cwd.0.join("file"), "attempt b").unwrap();
    mgr.accept_changes(&a.id, None).await.unwrap();
    mgr.shutdown();
    let restored = manager(temp.path(), Arc::default());
    assert!(restored.task_snapshot(&a.id).unwrap().applied);
    restored.unaccept_changes(&a.id).await.unwrap();
    restored.accept_changes(&b.id, Some(vec!["file".into()])).await.unwrap();
    assert_eq!(std::fs::read_to_string(root.join("file")).unwrap(), "attempt b");
    restored.unaccept_changes(&b.id).await.unwrap();
    assert!(!root.join("file").exists());
    restored.shutdown();
}

#[test]
fn agent_jj_remove() {
    let (_temp, root) = project();
    let a = start(&root, "one");
    std::fs::write(a.workspace_root.0.join("file"), "edit").unwrap();
    assert!(remove(&a, "other", true).is_err());
    remove(&a, "one", false).unwrap();
    assert!(!a.workspace_root.0.exists());
}
