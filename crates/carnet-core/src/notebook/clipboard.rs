//! Le presse-papiers est du contenu, jamais du HTML exécuté. html5ever lit les fragments
//! externes sans réseau. Seuls le texte, les types de blocs et les marques reconnus sont conservés.
use super::blocks::{valid_mark, BlockType, Span};
use html5ever::{parse_document, tendril::TendrilSink};
use markup5ever_rcdom::{Handle, NodeData, RcDom};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

type Marks = BTreeMap<String, String>;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ClipBlock {
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub spans: Vec<Span>,
    pub block: Option<BlockType>,
}

#[derive(Default)]
struct Builder {
    blocks: Vec<ClipBlock>,
    length: u32,
    fresh: bool,
}
impl Builder {
    fn block(&mut self, block: Option<BlockType>) {
        self.blocks.push(ClipBlock {
            text: String::new(),
            spans: Vec::new(),
            block,
        });
        self.length = 0;
        self.fresh = false;
    }
    fn append(&mut self, text: &str, marks: &Marks) {
        if text.is_empty() {
            return;
        }
        if self.fresh || self.blocks.is_empty() {
            self.block(None);
        }
        let b = self.blocks.last_mut().unwrap();
        b.text.push_str(text);
        let len = text.encode_utf16().count() as u32;
        if !marks.is_empty() {
            match b.spans.last_mut() {
                Some(s) if s.start + s.len == self.length && s.marks == *marks => s.len += len,
                _ => b.spans.push(Span {
                    start: self.length,
                    len,
                    marks: marks.clone(),
                }),
            }
        }
        self.length += len;
    }
}

fn style_marks(style: &str, marks: &mut Marks) {
    for declaration in style.split(';') {
        let Some((key, value)) = declaration.split_once(':') else {
            continue;
        };
        let value = value.trim();
        let (mark, enabled) = match key.trim() {
            "font-weight" => (
                "bold",
                value == "bold" || value.parse::<u16>().is_ok_and(|v| v >= 600),
            ),
            "font-style" => ("italic", value == "italic" || value == "oblique"),
            "text-decoration" | "text-decoration-line" => {
                ("strike", value.contains("line-through"))
            }
            _ => continue,
        };
        if enabled {
            marks.insert(mark.into(), "1".into());
        } else {
            marks.remove(mark);
        }
    }
}
fn html_node(n: &Handle, inherited: &Marks, ordered: bool, out: &mut Builder, depth: usize) {
    if depth > 128 {
        return;
    }
    let mut marks = inherited.clone();
    let mut list = ordered;
    let mut boundary = false;
    match &n.data {
        NodeData::Text { contents } => {
            let value = contents.borrow();
            if !(value.trim().is_empty() && (out.fresh || out.blocks.is_empty())) {
                out.append(&value, &marks);
            }
            return;
        }
        NodeData::Element { name, attrs, .. } => {
            use BlockType::*;
            let tag = name.local.as_ref();
            match tag {
                "head" | "style" | "script" | "iframe" | "object" | "svg" | "template" => return,
                "br" => {
                    out.append("\n", &marks);
                    return;
                }
                "ol" => list = true,
                "ul" => list = false,
                "b" | "strong" | "i" | "em" | "s" | "del" | "strike" | "code" | "mark" => {
                    let key = match tag {
                        "b" | "strong" => "bold",
                        "i" | "em" => "italic",
                        "code" => "code",
                        "mark" => "highlight",
                        _ => "strike",
                    };
                    marks.insert(
                        key.into(),
                        if key == "highlight" { "yellow" } else { "1" }.into(),
                    );
                }
                _ => {}
            }
            let kind = match tag {
                "h1" => Some(Heading1),
                "h2" => Some(Heading2),
                "h3" => Some(Heading3),
                "blockquote" => Some(Quote),
                "pre" => Some(Code),
                "li" => Some(if ordered { NumberedList } else { BulletList }),
                "hr" => Some(Divider),
                _ => None,
            };
            if kind.is_some() || tag == "p" {
                let nested_paragraph = tag == "p"
                    && !out.fresh
                    && out
                        .blocks
                        .last()
                        .is_some_and(|b| b.block.is_some() && b.text.is_empty());
                if !nested_paragraph {
                    out.block(kind);
                }
                boundary = true;
            } else if tag == "div" {
                out.fresh |= out.blocks.last().is_some_and(|b| !b.text.is_empty());
                boundary = true;
            }
            for attr in attrs.borrow().iter() {
                let key = attr.name.local.as_ref();
                let value = attr.value.as_ref();
                if key == "style" {
                    style_marks(value, &mut marks);
                }
                let mark = match key {
                    "href" if tag == "a" => "link",
                    "data-highlight" => "highlight",
                    "data-date" => "date",
                    "data-page" => "page",
                    _ => continue,
                };
                if valid_mark(mark, Some(value)) {
                    marks.insert(mark.into(), value.into());
                }
            }
        }
        _ => {}
    }
    for child in n.children.borrow().iter() {
        html_node(child, &marks, list, out, depth + 1);
    }
    if boundary {
        out.fresh = true;
    }
}

fn inline_md(mut text: &str, marks: &Marks, out: &mut Builder, depth: usize) {
    if depth > 12 {
        out.append(text, marks);
        return;
    }
    while !text.is_empty() {
        let i = text.find(['*', '`', '~', '[', '\\']).unwrap_or(text.len());
        out.append(&text[..i], marks);
        text = &text[i..];
        if text.is_empty() {
            break;
        }
        if let Some(rest) = text.strip_prefix('\\') {
            if let Some(c) = rest.chars().next() {
                out.append(&rest[..c.len_utf8()], marks);
                text = &rest[c.len_utf8()..];
                continue;
            }
        }
        if let Some(rest) = text.strip_prefix('[') {
            if let Some((label, dest)) = rest.split_once("](") {
                if let Some((url, tail)) = dest.split_once(')') {
                    if valid_mark("link", Some(url)) {
                        let mut attrs = marks.clone();
                        attrs.insert("link".into(), url.into());
                        inline_md(label, &attrs, out, depth + 1);
                        text = tail;
                        continue;
                    }
                }
            }
        }
        let mut consumed = false;
        for (delimiter, key) in [
            ("**", "bold"),
            ("~~", "strike"),
            ("`", "code"),
            ("*", "italic"),
        ] {
            if let Some((inside, tail)) = text
                .strip_prefix(delimiter)
                .and_then(|rest| rest.split_once(delimiter))
            {
                if inside.is_empty() {
                    continue;
                }
                let mut attrs = marks.clone();
                attrs.insert(key.into(), "1".into());
                if key == "code" {
                    out.append(inside, &attrs);
                } else {
                    inline_md(inside, &attrs, out, depth + 1);
                }
                text = tail;
                consumed = true;
                break;
            }
        }
        if !consumed {
            out.append(&text[..1], marks);
            text = &text[1..];
        }
    }
}

pub fn read_clipboard(source: &str, html: bool) -> Vec<ClipBlock> {
    let mut out = Builder::default();
    if html {
        let dom = parse_document(RcDom::default(), Default::default()).one(source);
        html_node(&dom.document, &Marks::new(), false, &mut out, 0);
    } else {
        use BlockType::*;
        let mut lines = source.lines();
        while let Some(line) = lines.next() {
            let fence = line.chars().take_while(|&c| c == '`').count();
            if fence >= 3 {
                let mut body = Vec::new();
                for code in lines.by_ref() {
                    let trimmed = code.trim_end();
                    if trimmed.len() >= fence && trimmed.bytes().all(|b| b == b'`') {
                        break;
                    }
                    body.push(code);
                }
                out.block(Some(Code));
                out.append(&body.join("\n"), &Marks::new());
                continue;
            }
            let (block, text) = [
                ("### ", Heading3),
                ("## ", Heading2),
                ("# ", Heading1),
                ("> ", Quote),
                ("- ", BulletList),
                ("1. ", NumberedList),
            ]
            .iter()
            .find_map(|(p, k)| line.strip_prefix(p).map(|s| (Some(*k), s)))
            .unwrap_or((None, line));
            if line == "---" {
                out.block(Some(Divider));
                continue;
            }
            out.block(block);
            inline_md(text.trim_end_matches('\r'), &Marks::new(), &mut out, 0);
        }
    }
    out.blocks
}

fn escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}
fn md_escape(s: &str) -> String {
    s.chars()
        .flat_map(|c| {
            let escape = "\\*`~[]".contains(c);
            escape.then_some('\\').into_iter().chain(Some(c))
        })
        .collect()
}

pub fn write_clipboard(blocks: &[ClipBlock]) -> (String, String) {
    use BlockType::*;
    let mut html = String::new();
    let mut md = Vec::new();
    for b in blocks {
        if b.block == Some(Code) {
            html.push_str(&format!("<pre>{}</pre>", escape(&b.text)));
            let longest = b.text.split(|c| c != '`').map(str::len).max().unwrap_or(0);
            let fence = "`".repeat(3.max(longest + 1));
            md.push(format!("{fence}\n{}\n{fence}", b.text));
            continue;
        }
        let (tag, prefix) = match b.block {
            Some(Heading1) => ("h1", "# "),
            Some(Heading2) => ("h2", "## "),
            Some(Heading3) => ("h3", "### "),
            Some(Quote) => ("blockquote", "> "),
            Some(BulletList) => ("li", "- "),
            Some(NumberedList) => ("li", "1. "),
            Some(Divider) => {
                html.push_str("<hr>");
                md.push("---".into());
                continue;
            }
            _ => ("p", ""),
        };
        let wrapper = match b.block {
            Some(BulletList) => Some("ul"),
            Some(NumberedList) => Some("ol"),
            _ => None,
        };
        if let Some(w) = wrapper {
            html.push_str(&format!("<{w}>"));
        }
        html.push_str(&format!("<{tag}>"));
        let mut line = String::from(prefix);
        let units: Vec<_> = b.text.encode_utf16().collect();
        let mut cursor = 0;
        for s in &b.spans {
            let start = s.start as usize;
            let end = start.saturating_add(s.len as usize);
            if start < cursor || end > units.len() {
                continue;
            }
            let gap = String::from_utf16_lossy(&units[cursor..start]);
            html.push_str(&escape(&gap));
            line.push_str(&md_escape(&gap));
            let text = String::from_utf16_lossy(&units[start..end]);
            let mut h = escape(&text);
            let mut m = md_escape(&text);
            for (k, v) in &s.marks {
                if !valid_mark(k, Some(v)) {
                    continue;
                }
                let (t, sep) = match k.as_str() {
                    "bold" => ("strong", "**"),
                    "italic" => ("em", "*"),
                    "strike" => ("s", "~~"),
                    "code" => ("code", "`"),
                    "link" => {
                        h = format!("<a href=\"{}\">{h}</a>", escape(v));
                        m = format!("[{m}]({v})");
                        continue;
                    }
                    "highlight" | "date" | "page" => {
                        h = format!("<span data-{k}=\"{}\">{h}</span>", escape(v));
                        continue;
                    }
                    _ => continue,
                };
                h = format!("<{t}>{h}</{t}>");
                m = format!("{sep}{m}{sep}");
            }
            html.push_str(&h);
            line.push_str(&m);
            cursor = end;
        }
        let tail = String::from_utf16_lossy(&units[cursor..]);
        html.push_str(&escape(&tail));
        line.push_str(&md_escape(&tail));
        html.push_str(&format!("</{tag}>"));
        if let Some(w) = wrapper {
            html.push_str(&format!("</{w}>"));
        }
        md.push(line);
    }
    (html, md.join("\n"))
}
