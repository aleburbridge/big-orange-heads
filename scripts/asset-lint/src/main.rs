mod formats;
mod webm;

use std::error::Error;
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Command, ExitCode, Stdio};

type Result<T> = std::result::Result<T, Box<dyn Error>>;

fn placement_error(path: &str) -> Option<&'static str> {
    if path == "assets/AGENTS.md" {
        return None;
    }
    let ext = Path::new(path)
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("");
    let lower = ext.to_ascii_lowercase();
    let valid = |dir: &str| path.starts_with(dir) && ext == lower;
    match lower.as_str() {
        "glb" if valid("assets/models/") => None,
        "webm" if valid("assets/audio/") || valid("assets/sprites/") => None,
        "webp" | "svg" if valid("assets/sprites/") => None,
        "woff" | "woff2" | "ttf" | "otf" if valid("assets/fonts/") => None,
        "blend" => Some(
            "Keep Blender projects outside the repository. Export .glb models to assets/models/.",
        ),
        "glb" | "gltf" | "obj" | "fbx" | "stl" | "dae" => {
            Some("Export the model as binary glTF (.glb) and place it in assets/models/.")
        }
        "webm" => Some("Use .webm in assets/audio/ for Opus audio or assets/sprites/ for video."),
        "webp" | "svg" => Some("Place .webp and .svg sprites in assets/sprites/."),
        "woff" | "woff2" | "ttf" | "otf" | "eot" => {
            Some("Place .woff2, .woff, .ttf or .otf fonts in assets/fonts/.")
        }
        "mp3" | "wav" | "ogg" | "oga" | "opus" | "flac" | "aac" | "m4a" | "aiff" | "aif"
        | "wma" => Some("Convert the audio to Opus WebM (.webm) and place it in assets/audio/."),
        "png" | "jpg" | "jpeg" | "gif" | "bmp" | "tif" | "tiff" | "avif" | "heic" | "ico"
        | "psd" => Some("Convert the image to WebP (.webp) and place it in assets/sprites/."),
        "mp4" | "m4v" | "mov" | "avi" | "mkv" | "ogv" | "mpg" | "mpeg" | "wmv" => {
            Some("Convert the video to WebM (.webm) and place it in assets/sprites/.")
        }
        _ if path.starts_with("assets/") => Some(
            "Move this file outside assets/. Only assets/AGENTS.md and the formats listed there are allowed.",
        ),
        _ => None,
    }
}

fn list_files(args: &[&str]) -> Result<String> {
    let files = Command::new("git")
        .args(["ls-files", "-z", "--cached"])
        .args(args)
        .output()?;
    if !files.status.success() {
        return Err("git ls-files failed".into());
    }
    Ok(String::from_utf8(files.stdout)?)
}

fn index_entry(entry: &str) -> Result<(&str, &str, bool)> {
    let (info, path) = entry.split_once('\t').ok_or("Invalid Git index entry")?;
    let (mode, rest) = info.split_once(' ').ok_or("Invalid Git index entry")?;
    let (id, _) = rest.split_once(' ').ok_or("Invalid Git index entry")?;
    Ok((path, id, mode == "120000"))
}

fn read_blob(input: &mut impl Write, output: &mut impl BufRead, id: &str) -> Result<Vec<u8>> {
    writeln!(input, "{id}")?;
    let mut header = String::new();
    output.read_line(&mut header)?;
    let size = header
        .trim_end()
        .strip_prefix(&format!("{id} blob "))
        .ok_or("Git could not read a staged asset")?
        .parse()?;
    let mut bytes = vec![0; size];
    output.read_exact(&mut bytes)?;
    output.read_exact(&mut [0])?;
    Ok(bytes)
}

fn check(staged: bool) -> Result<usize> {
    let files = if staged {
        list_files(&["--stage"])?
    } else {
        // Check even ignored files under assets/ while skipping generated output elsewhere.
        let mut files = list_files(&["--others", "--exclude-standard", "--", ":!assets/"])?;
        files.push_str(&list_files(&["--others", "--", "assets/"])?);
        files
    };
    // Use one Git process for all staged assets, including partially staged files.
    let mut git = staged
        .then(|| {
            Command::new("git")
                .args(["cat-file", "--batch"])
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .spawn()
        })
        .transpose()?;
    let mut blobs = git.as_mut().map(|child| {
        (
            child.stdin.take().unwrap(),
            BufReader::new(child.stdout.take().unwrap()),
        )
    });
    let mut errors = 0;
    for entry in files.split_terminator('\0') {
        let (path, id, symlink) = if staged {
            index_entry(entry)?
        } else {
            let metadata = match fs::symlink_metadata(entry) {
                Ok(metadata) => metadata,
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => continue,
                Err(error) => return Err(error.into()),
            };
            (entry, "", metadata.is_symlink())
        };
        let mut error = placement_error(path);
        if error.is_none() && path.starts_with("assets/") {
            if symlink {
                error =
                    Some("Store the asset itself in the repository instead of a symbolic link.");
            } else if path != "assets/AGENTS.md" {
                let bytes = match &mut blobs {
                    Some((input, output)) => read_blob(input, output, id)?,
                    None => fs::read(path)?,
                };
                error = formats::validate(path, &bytes);
            }
        }
        if let Some(error) = error {
            eprintln!("ERROR: {path:?} — {error}");
            errors += 1;
        }
    }
    drop(blobs);
    if let Some(mut git) = git
        && !git.wait()?.success()
    {
        return Err("git cat-file failed".into());
    }
    Ok(errors)
}

fn main() -> ExitCode {
    let staged = match std::env::args().skip(1).collect::<Vec<_>>().as_slice() {
        [] => false,
        [flag] if flag == "--staged" => true,
        _ => {
            eprintln!("Usage: asset-lint [--staged]");
            return ExitCode::FAILURE;
        }
    };
    match check(staged) {
        Ok(0) => ExitCode::SUCCESS,
        Ok(count) => {
            eprintln!("asset-lint: {count} violations. See assets/AGENTS.md.");
            ExitCode::FAILURE
        }
        Err(error) => {
            eprintln!("asset-lint: {error}");
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use super::placement_error;

    #[test]
    fn accepts_only_the_assigned_paths() {
        for path in [
            "assets/AGENTS.md",
            "assets/models/chess/board.glb",
            "assets/audio/music/track.webm",
            "assets/sprites/face.svg",
            "assets/sprites/face.webp",
            "assets/sprites/smoke.webm",
            "assets/fonts/title.ttf",
            "assets/fonts/body.woff2",
            "docs/credits.md",
            "scripts/export.py",
        ] {
            assert_eq!(placement_error(path), None, "{path}");
        }
        for path in [
            "assets/notes/AGENTS.md",
            "assets/README.md",
            "assets/no_extension",
            "assets/.hidden",
            "assets/models/face.webp",
            "assets/sprites/board.glb",
            "assets/audio/track.WEBM",
            "assets/fonts/body.svg",
            "assets/video/smoke.webm",
            "public/board.glb",
            "public/face.webp",
            "docs/face.svg",
            "src/body.woff2",
            "public/track.webm",
            "source.blend",
            "docs/face.JPEG",
            "public/photo.jpg",
            "public/image.png",
            "public/video.mp4",
            "public/sound.mp3",
            "public/sound.wav",
            "public/sound.ogg",
        ] {
            assert!(placement_error(path).is_some(), "{path}");
        }
    }
}
