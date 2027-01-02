// Inspect EBML metadata rather than matching codec names in arbitrary tags or video data.
// Each element starts with a variable-width ID and a variable-width payload size.
fn vint(bytes: &mut &[u8], size: bool) -> Option<u64> {
    let first = *bytes.first()?;
    let width = first.leading_zeros() as usize + 1;
    if width > 8 {
        return None;
    }
    let (encoded, rest) = bytes.split_at_checked(width)?;
    *bytes = rest;
    let mut value = encoded
        .iter()
        .fold(0, |n, byte| (n << 8) | u64::from(*byte));
    if size {
        let mask = (1 << (width * 7)) - 1;
        value &= mask;
        // An unknown-size segment extends to the end of the stream.
        if value == mask {
            return Some(bytes.len() as u64);
        }
    }
    Some(value)
}

fn next<'a>(bytes: &mut &'a [u8]) -> Option<(u64, &'a [u8])> {
    let id = vint(bytes, false)?;
    let size = usize::try_from(vint(bytes, true)?).ok()?;
    let (payload, rest) = bytes.split_at_checked(size)?;
    *bytes = rest;
    Some((id, payload))
}

fn element(mut bytes: &[u8], wanted: u64) -> Option<&[u8]> {
    while let Some((id, payload)) = next(&mut bytes) {
        if id == wanted {
            return Some(payload);
        }
    }
    None
}

fn valid(bytes: &[u8], audio: bool) -> Option<bool> {
    let header = element(bytes, 0x1a45dfa3)?;
    if element(header, 0x4282)? != b"webm" {
        return Some(false);
    }
    let segment = element(bytes, 0x18538067)?;
    let mut tracks = element(segment, 0x1654ae6b)?;
    let mut found = false;
    while !tracks.is_empty() {
        let (id, track) = next(&mut tracks)?;
        if id != 0xae {
            continue;
        }
        let kind = element(track, 0x83)?;
        let codec = element(track, 0x86)?;
        if kind == [2] {
            if codec != b"A_OPUS" || !element(track, 0x63a2)?.starts_with(b"OpusHead") {
                return Some(false);
            }
            found |= audio;
        } else if !audio && kind == [1] && matches!(codec, b"V_VP8" | b"V_VP9" | b"V_AV1") {
            found = true;
        } else {
            return Some(false);
        }
    }
    Some(found)
}

pub fn validate(bytes: &[u8], audio: bool) -> Option<&'static str> {
    if valid(bytes, audio) == Some(true) {
        return None;
    }
    if audio {
        Some("Encode this file as audio-only WebM with the Opus codec for assets/audio/.")
    } else {
        Some(
            "Use WebM video with VP8, VP9 or AV1 and Opus for any audio track. Place audio-only files in assets/audio/.",
        )
    }
}

#[cfg(test)]
mod tests {
    use super::validate;

    // Minimal WebM metadata with one track. The segment uses an unknown length.
    const OPUS: &[u8] = b"\x1a\x45\xdf\xa3\x87\x42\x82\x84webm\x18\x53\x80\x67\xff\x16\x54\xae\x6b\x9a\xae\x98\x83\x81\x02\x86\x86A_OPUS\x63\xa2\x88OpusHead\xec\x80";
    const VIDEO: &[u8] = b"\x1a\x45\xdf\xa3\x87\x42\x82\x84webm\x18\x53\x80\x67\xff\x16\x54\xae\x6b\x8c\xae\x8a\x83\x81\x01\x86\x85V_VP9";

    #[test]
    fn distinguishes_opus_audio_and_video() {
        assert_eq!(validate(OPUS, true), None);
        assert_eq!(validate(VIDEO, false), None);
        assert!(validate(OPUS, false).is_some());
        assert!(validate(VIDEO, true).is_some());
    }

    #[test]
    fn checks_every_track_of_a_sprite_video() {
        let mut video = VIDEO.to_vec();
        // Append the audio TrackEntry and extend the one-byte Tracks size.
        let entry = OPUS.windows(2).position(|w| w == [0xae, 0x98]).unwrap();
        video[entry - 1] += (OPUS.len() - entry) as u8;
        video.extend_from_slice(&OPUS[entry..]);
        assert_eq!(validate(&video, false), None);
        assert!(validate(&video, true).is_some());
        let offset = video.windows(6).position(|w| w == b"A_OPUS").unwrap();
        video[offset..offset + 6].copy_from_slice(b"A_FLAC");
        assert!(validate(&video, false).is_some());
    }

    #[test]
    fn rejects_truncation_and_codec_names_in_unrelated_data() {
        for end in 0..OPUS.len() {
            assert!(validate(&OPUS[..end], true).is_some());
        }
        assert!(validate(b"\x1a\x45\xdf\xa3webm A_OPUS OpusHead", true).is_some());
        let mut wrong_codec = OPUS.to_vec();
        let offset = wrong_codec.windows(6).position(|w| w == b"A_OPUS").unwrap();
        wrong_codec[offset..offset + 6].copy_from_slice(b"A_FLAC");
        assert!(validate(&wrong_codec, true).is_some());
    }
}
