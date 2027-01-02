use crate::Result;
use crate::git::{index_entry, list_files};
use std::fs;
use std::io::ErrorKind;
use std::path::Path;

fn violation(path: &Path, regular: bool) -> usize {
    if regular && path.extension().is_some_and(|ext| ext == "md") {
        return 0;
    }
    eprintln!(
        "ERROR: {path:?} — Only regular .md files belong in docs/. Put artwork in assets/ per assets/AGENTS.md."
    );
    1
}

// Include ignored files without following symbolic links.
fn walk(dir: &Path) -> Result<usize> {
    let mut errors = 0;
    for entry in dir.read_dir()? {
        let entry = entry?;
        let kind = entry.file_type()?;
        if kind.is_dir() {
            errors += walk(&entry.path())?;
        } else {
            errors += violation(&entry.path(), kind.is_file());
        }
    }
    Ok(errors)
}

pub(super) fn check(staged: bool) -> Result<usize> {
    let root = Path::new("docs");
    if staged {
        let mut errors = 0;
        for entry in list_files(&["--stage", "--", "docs"])?.split_terminator('\0') {
            let (path, _, regular) = index_entry(entry)?;
            errors += violation(Path::new(path), regular);
        }
        return Ok(errors);
    }
    match fs::symlink_metadata(root) {
        Ok(meta) if meta.is_dir() => walk(root),
        Ok(_) => Ok(violation(root, false)),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(0),
        Err(error) => Err(error.into()),
    }
}
