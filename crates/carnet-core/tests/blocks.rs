mod common;

use carnet_core::notebook::blocks::BlockType;
use carnet_core::{Day, NewEntry, Notebook, Place};
use common::{clock, notebook, sync};
use proptest::prelude::*;

fn day() -> Day {
    "2034-03-18".parse().unwrap()
}
fn add(nb: &mut Notebook, text: &str) -> String {
    nb.add(
        Place::day(day()),
        NewEntry {
            text: text.into(),
            ..Default::default()
        },
    )
    .unwrap()
}

#[test]
fn rich_text_roundtrips_without_migrating_plain_entries() {
    let c = clock(1000.);
    let mut a = notebook(1, &c);
    a.stamp_schema().unwrap();
    let id = add(&mut a, "a🌿bc");
    assert!(a.format_text(&id, 2, 1, "bold", Some("1")).is_err());
    a.format_text(&id, 1, 2, "bold", Some("1")).unwrap();
    assert_eq!(a.schema(), 1);
    assert_eq!(a.get(&id).unwrap().spans[0].len, 2);
    a.set_block_type(&id, BlockType::Callout).unwrap();
    a.set_block_option(&id, "color", Some("blue")).unwrap();
    assert_eq!(a.schema(), 2);
    a.format_text(&id, 1, 2, "bold", None).unwrap();
    let mut b = notebook(2, &c);
    sync(&mut a, &mut b);
    let entry = b.get(&id).unwrap();
    assert!(entry.spans.is_empty());
    assert_eq!(entry.options["color"], "blue");
    assert_eq!(entry.text, "a🌿bc");
}

#[test]
fn line_highlight_converges_and_survives_a_snapshot() {
    let c = clock(1000.);
    let mut a = notebook(1, &c);
    let mut b = notebook(2, &c);
    let id = add(&mut a, "Une ligne");
    let schema = a.schema();
    assert_eq!(a.get(&id).unwrap().hl, 0);
    assert!(a.set_highlight(&id, 6).is_err());
    a.set_highlight(&id, 1).unwrap();
    sync(&mut a, &mut b);
    a.set_highlight(&id, 2).unwrap();
    b.set_highlight(&id, 0).unwrap();
    sync(&mut a, &mut b);
    let agreed = a.get(&id).unwrap().hl;
    assert!([0, 2].contains(&agreed));
    assert_eq!(b.get(&id).unwrap().hl, agreed);
    a.break_history();
    a.set_highlight(&id, 5).unwrap();
    assert!(a.undo_edit(false).unwrap());
    assert_eq!(a.get(&id).unwrap().hl, agreed);
    assert!(a.undo_edit(true).unwrap());
    assert_eq!(a.schema(), schema);
    let mut restored = notebook(3, &c);
    restored.apply_update(&a.encode_state()).unwrap();
    assert_eq!(restored.get(&id).unwrap().hl, 5);
}

#[test]
fn undo_groups_typing_and_replicates_only_local_edits() {
    let c = clock(1000.);
    let mut a = notebook(1, &c);
    let mut b = notebook(2, &c);
    let id = add(&mut a, "ab");
    sync(&mut a, &mut b);
    a.take_updates();
    a.break_history();
    a.splice_text(&id, 0, 0, "1").unwrap();
    a.splice_text(&id, 1, 0, "2").unwrap();
    b.splice_text(&id, 2, 0, "R").unwrap();
    sync(&mut a, &mut b);
    c.set(c.get() + 501.);
    a.format_text(&id, 0, 2, "italic", Some("1")).unwrap();
    sync(&mut a, &mut b);
    a.take_updates();
    for expected in ["12abR", "abR"] {
        assert!(a.undo_edit(false).unwrap());
        for delta in a.take_updates() {
            b.apply_update(&delta).unwrap();
        }
        assert_eq!(a.get(&id).unwrap().text, expected);
        assert_eq!(a.get(&id), b.get(&id));
        assert!(b.get(&id).unwrap().spans.is_empty());
    }
    assert!(a.undo_edit(true).unwrap());
    assert_eq!(a.get(&id).unwrap().text, "12abR");
}

proptest! {
    #[test]
    fn concurrent_moves_and_marks_converge(ops in prop::collection::vec((0usize..2, 0usize..5, 0usize..6, 0usize..4), 2..40)) {
        let clock = clock(1000.);
        let mut replicas = [notebook(1, &clock), notebook(2, &clock)];
        let ids: Vec<_> = (0..5).map(|_| add(&mut replicas[0], "abcd")).collect();
        let (a,b) = replicas.split_at_mut(1);
        sync(&mut a[0], &mut b[0]);
        for (r, i, j, op) in ops {
            let replica = &mut replicas[r];
            match op {
                0 => { let _ = replica.move_block(&ids[i], ids.get(j).map(String::as_str), None); }
                1 => { let _ = replica.move_block(&ids[i], None, ids.get(j).map(String::as_str)); }
                2 => { let _ = replica.format_text(&ids[i], (j%3) as u32, 1, if r==0 {"bold"} else {"italic"}, Some("1")); }
                _ => { let _ = replica.delete(&ids[i]); }
            }
        }
        let (a,b) = replicas.split_at_mut(1);
        sync(&mut a[0], &mut b[0]);
        let view = a[0].day_view(day(), day(), 0);
        prop_assert_eq!(&view, &b[0].day_view(day(), day(), 0));
        let mut seen = std::collections::HashMap::new();
        for line in view.lines {
            let e = line.entry;
            prop_assert_eq!(a[0].get(&e.id).unwrap().parent, e.parent.clone());
            prop_assert_eq!(a[0].get(&e.id).unwrap().depth, e.depth);
            prop_assert_eq!(e.parent.as_ref().map(|p| seen.get(p).copied()), e.depth.checked_sub(1).map(Some));
            prop_assert!(seen.insert(e.id, e.depth).is_none());
        }
        prop_assert_eq!(seen.len(), a[0].all().iter().filter(|e| e.deleted_at.is_none()).count());
    }
}

#[test]
fn clipboard_reads_external_formats_and_exports_safe_markup() {
    use carnet_core::notebook::clipboard::{read_clipboard, write_clipboard};
    let corpus = [
        (
            "<div class='notion-text-block'><div><strong>été 🌿</strong></div></div>",
            "bold",
        ),
        (
            "<b style='font-weight:normal'><span style='font-style: italic'>été 🌿</span></b>",
            "italic",
        ),
        (
            "<div><font face='Helvetica'><strike>été 🌿</strike></font></div>",
            "strike",
        ),
        ("<p><a href='https://example.org'>été 🌿</a></p>", "link"),
    ];
    for (html, key) in corpus {
        let blocks = read_clipboard(html, true);
        assert_eq!(blocks.len(), 1);
        assert_eq!(blocks[0].text, "été 🌿");
        assert_eq!(blocks[0].spans[0].len, 6);
        assert!(blocks[0].spans[0].marks.contains_key(key));
        let (html, md) = write_clipboard(&blocks);
        for result in [read_clipboard(&html, true), read_clipboard(&md, false)] {
            assert_eq!(result[0].text, blocks[0].text);
            assert_eq!(result[0].spans, blocks[0].spans);
        }
    }
    let (html, _) = write_clipboard(&read_clipboard(
        "<p>&lt;ok&gt;<script>ignored</script><a href='ftp://invalid'>!</a></p>",
        true,
    ));
    assert_eq!(html, "<p>&lt;ok&gt;!</p>");
}

#[test]
fn clipboard_keeps_nested_list_paragraphs_and_fenced_code() {
    use carnet_core::notebook::clipboard::{read_clipboard, write_clipboard};
    let blocks = read_clipboard("<ul><li><div><p>Une idée</p></div></li></ul>", true);
    assert_eq!(blocks.len(), 1);
    assert_eq!(blocks[0].block, Some(BlockType::BulletList));
    let blocks = read_clipboard("````rust\n// ```\n*x*\n````", false);
    let (html, md) = write_clipboard(&blocks);
    for copy in [read_clipboard(&html, true), read_clipboard(&md, false)] {
        assert_eq!(copy.len(), 1);
        assert_eq!(copy[0].text, "// ```\n*x*");
        assert_eq!(copy[0].block, Some(BlockType::Code));
    }
}
