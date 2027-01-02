use std::fs;
use std::path::PathBuf;
use std::process::Command;

const ALL: &str = env!("CARGO_BIN_EXE_lint-big-orange-heads");
const DOCS: &str = env!("CARGO_BIN_EXE_lint-docs");
const ASSETS: &str = env!("CARGO_BIN_EXE_lint-assets");

struct Repo(PathBuf);

impl Repo {
    fn new(name: &str) -> Self {
        let path = std::env::temp_dir().join(format!("lint-{name}-{}", std::process::id()));
        fs::create_dir(&path).unwrap();
        let repo = Self(path);
        repo.git(&["init", "--quiet"]);
        fs::create_dir_all(repo.0.join("docs/sub dir")).unwrap();
        fs::create_dir_all(repo.0.join("assets/sprites")).unwrap();
        repo.write("docs/sub dir/art.md", "");
        repo.write("outside.json", "{}");
        repo.write(".gitignore", "*.log\n");
        repo.git(&["add", "."]);
        repo
    }

    fn write(&self, name: &str, content: &str) {
        fs::write(self.0.join(name), content).unwrap();
    }

    fn run(&self, command: &str, args: &[&str], success: bool) -> String {
        let output = Command::new(command)
            .args(args)
            .current_dir(&self.0)
            .env_remove("GIT_DIR")
            .env_remove("GIT_WORK_TREE")
            .env_remove("GIT_INDEX_FILE")
            .output()
            .unwrap();
        assert_eq!(output.status.success(), success, "{output:?}");
        String::from_utf8(if success {
            output.stdout
        } else {
            output.stderr
        })
        .unwrap()
    }

    fn git(&self, args: &[&str]) -> String {
        self.run("git", args, true)
    }
}

impl Drop for Repo {
    fn drop(&mut self) {
        fs::remove_dir_all(&self.0).unwrap();
    }
}

#[test]
fn docs_include_ignored_files_only_in_the_working_tree() {
    let repo = Repo::new("docs-disk");
    repo.run(DOCS, &[], true);
    let invalid = [
        "note.MD",
        "sub dir/no extension",
        "sub dir/study.html",
        "hidden.log",
        "art.md.svg",
    ];
    for file in invalid {
        repo.write(&format!("docs/{file}"), "");
    }
    let errors = repo.run(DOCS, &[], false);
    for file in invalid {
        assert!(
            errors.contains(file.rsplit('/').next().unwrap()),
            "{errors}"
        );
    }
    repo.run(DOCS, &["--staged"], true);
    repo.run(DOCS, &["--unknown"], false);
}

#[test]
fn docs_reject_staged_links_even_when_named_markdown() {
    let repo = Repo::new("docs-link");
    // Set the Git mode directly so Windows hosts need no symlink privileges.
    let blob = repo.git(&["rev-parse", ":outside.json"]);
    let link = format!("120000,{},docs/link.md", blob.trim());
    repo.git(&["update-index", "--add", "--cacheinfo", &link]);
    assert!(repo.run(DOCS, &["--staged"], false).contains("link.md"));
}

#[test]
fn combined_command_reports_both_checks_and_honors_the_index() {
    let repo = Repo::new("combined");
    let staged = &["--staged"];
    repo.run(ALL, &[], true);
    repo.run(ALL, staged, true);

    let study = "docs/sub dir/study.html";
    let sprite = "assets/sprites/icon.svg";
    repo.write(study, "");
    repo.git(&["add", study]);
    fs::remove_file(repo.0.join(study)).unwrap();
    repo.run(ASSETS, staged, true);
    assert!(repo.run(ALL, staged, false).contains(study));

    repo.write(sprite, "invalid");
    repo.git(&["add", sprite]);
    repo.write(sprite, "<svg/>");
    repo.run(ALL, &[], true);
    let errors = repo.run(ALL, staged, false);
    assert!(
        errors.contains(study) && errors.contains(sprite),
        "{errors}"
    );

    repo.git(&["add", "-u", "--", study]);
    repo.run(DOCS, staged, true);
    assert!(repo.run(ALL, staged, false).contains(sprite));
    repo.git(&["add", sprite]);
    repo.run(ALL, staged, true);
}
