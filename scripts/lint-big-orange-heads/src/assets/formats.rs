use super::webm;

fn size(bytes: &[u8], offset: usize) -> usize {
    u32::from_le_bytes(bytes[offset..offset + 4].try_into().unwrap()) as usize
}

fn svg(bytes: &[u8]) -> bool {
    let Ok(text) = std::str::from_utf8(bytes) else {
        return false;
    };
    let mut root = text.trim_start_matches('\u{feff}').trim_start();
    // Skip an XML declaration, comments and a simple SVG doctype before the root.
    while let Some(end) = match root {
        text if text.starts_with("<?xml") => Some("?>"),
        text if text.starts_with("<!--") => Some("-->"),
        text if text.starts_with("<!DOCTYPE svg") => Some(">"),
        _ => None,
    } {
        let Some((_, rest)) = root.split_once(end) else {
            return false;
        };
        root = rest.trim_start();
    }
    root.strip_prefix("<svg")
        .is_some_and(|rest| rest.starts_with([' ', '\t', '\r', '\n', '>', '/']))
}

pub fn validate(path: &str, bytes: &[u8]) -> Option<&'static str> {
    match path.rsplit_once('.')?.1 {
        "webm" => webm::validate(bytes, path.starts_with("assets/audio/")),
        "glb"
            if bytes.len() < 20
                || !bytes.starts_with(b"glTF")
                || size(bytes, 4) != 2
                || size(bytes, 8) != bytes.len()
                || &bytes[16..20] != b"JSON" =>
        {
            Some("Export a binary glTF 2.0 model (.glb) with a valid header and length.")
        }
        "webp"
            if bytes.len() < 20
                || !bytes.starts_with(b"RIFF")
                || size(bytes, 4) != bytes.len() - 8
                || &bytes[8..12] != b"WEBP"
                || !matches!(&bytes[12..16], b"VP8 " | b"VP8L" | b"VP8X") =>
        {
            Some("Encode this sprite as WebP (.webp) with a valid RIFF header and length.")
        }
        "svg" if !svg(bytes) => Some("Save this sprite as an SVG document with an <svg> root."),
        "woff" if !bytes.starts_with(b"wOFF") => Some("Encode this font as WOFF (.woff)."),
        "woff2" if !bytes.starts_with(b"wOF2") => Some("Encode this font as WOFF2 (.woff2)."),
        "ttf" if !bytes.starts_with(b"\0\x01\0\0") && !bytes.starts_with(b"true") => {
            Some("Use a TrueType font (.ttf).")
        }
        "otf" if !bytes.starts_with(b"OTTO") && !bytes.starts_with(b"\0\x01\0\0") => {
            Some("Use an OpenType font (.otf).")
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::validate;

    #[test]
    fn verifies_headers_and_lengths() {
        let glb = b"glTF\x02\0\0\0\x18\0\0\0\x04\0\0\0JSON{}  ";
        let webp = b"RIFF\x0c\0\0\0WEBPVP8L\0\0\0\0";
        for (path, bytes) in [
            ("model.glb", glb.as_slice()),
            ("sprite.webp", webp.as_slice()),
            (
                "sprite.svg",
                b"<?xml version=\"1.0\"?>\n<!-- comment -->\n<svg/>",
            ),
            ("font.woff", b"wOFF"),
            ("font.woff2", b"wOF2"),
            ("font.ttf", b"\0\x01\0\0"),
            ("font.otf", b"OTTO"),
        ] {
            assert_eq!(validate(path, bytes), None, "{path}");
            assert!(validate(path, b"\x89PNG\r\n\x1a\n").is_some(), "{path}");
        }
        assert!(validate("model.glb", &glb[..20]).is_some());
        assert!(validate("sprite.webp", &webp[..16]).is_some());
        assert!(validate("sprite.svg", b"<html><svg/></html>").is_some());
    }
}
