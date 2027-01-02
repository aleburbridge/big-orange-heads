use crate::Result;
use std::process::Command;

pub fn list_files(args: &[&str]) -> Result<String> {
    let files = Command::new("git")
        .args(["ls-files", "-z", "--cached"])
        .args(args)
        .output()?;
    if !files.status.success() {
        return Err("git ls-files failed".into());
    }
    Ok(String::from_utf8(files.stdout)?)
}

pub fn index_entry(entry: &str) -> Result<(&str, &str, bool)> {
    let (info, path) = entry.split_once('\t').ok_or("Invalid Git index entry")?;
    let (mode, rest) = info.split_once(' ').ok_or("Invalid Git index entry")?;
    let (id, _) = rest.split_once(' ').ok_or("Invalid Git index entry")?;
    Ok((path, id, matches!(mode, "100644" | "100755")))
}
