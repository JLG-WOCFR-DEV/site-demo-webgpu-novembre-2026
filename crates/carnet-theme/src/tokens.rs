// Généré par tools/tokens.mjs à partir de design/tokens.json.
const fn rgba(rgb: [u8; 3], alpha: f32) -> [f32; 4] {
    [
        rgb[0] as f32 / 255.0,
        rgb[1] as f32 / 255.0,
        rgb[2] as f32 / 255.0,
        alpha,
    ]
}

pub const PAPER_LIGHT: [f32; 4] = rgba([245, 243, 238], 1.0);
pub const PAPER_DARK: [f32; 4] = rgba([29, 28, 26], 1.0);
pub const PAPER_WHITE: [f32; 4] = rgba([255, 253, 248], 1.0);
pub const PAPER_KRAFT: [f32; 4] = rgba([233, 215, 185], 1.0);
pub const INK_LIGHT: [f32; 4] = rgba([29, 40, 64], 1.0);
pub const INK_DARK: [f32; 4] = rgba([220, 216, 206], 1.0);
pub const INK_SOFT_LIGHT: [f32; 4] = rgba([91, 99, 120], 1.0);
pub const INK_SOFT_DARK: [f32; 4] = rgba([157, 153, 143], 1.0);
pub const PENCIL_LIGHT: [f32; 4] = rgba([100, 104, 115], 1.0);
pub const PENCIL_DARK: [f32; 4] = rgba([147, 144, 137], 1.0);
pub const ACCENT_LIGHT: [f32; 4] = rgba([44, 106, 86], 1.0);
pub const ACCENT_DARK: [f32; 4] = rgba([127, 192, 166], 1.0);
pub const KRAFT_INK_SOFT: [f32; 4] = rgba([77, 77, 75], 1.0);
pub const KRAFT_PENCIL: [f32; 4] = rgba([97, 87, 73], 1.0);
pub const KRAFT_ACCENT: [f32; 4] = rgba([38, 87, 71], 1.0);
pub const INK_NOIRE_LIGHT: [f32; 4] = rgba([35, 33, 30], 1.0);
pub const INK_NOIRE_DARK: [f32; 4] = rgba([235, 232, 227], 1.0);
pub const INK_SEPIA_LIGHT: [f32; 4] = rgba([89, 57, 31], 1.0);
pub const INK_SEPIA_DARK: [f32; 4] = rgba([231, 199, 161], 1.0);
pub const INK_BOUTEILLE_LIGHT: [f32; 4] = rgba([35, 70, 56], 1.0);
pub const INK_BOUTEILLE_DARK: [f32; 4] = rgba([171, 211, 188], 1.0);
pub const INK_PRUNE_LIGHT: [f32; 4] = rgba([80, 53, 78], 1.0);
pub const INK_PRUNE_DARK: [f32; 4] = rgba([220, 190, 219], 1.0);
pub const ERROR_LIGHT: [f32; 4] = rgba([146, 45, 41], 1.0);
pub const ERROR_DARK: [f32; 4] = rgba([243, 167, 160], 1.0);
pub const MOOD_1: [f32; 4] = rgba([93, 116, 166], 1.0);
pub const MOOD_2: [f32; 4] = rgba([143, 169, 201], 1.0);
pub const MOOD_3: [f32; 4] = rgba([201, 193, 174], 1.0);
pub const MOOD_4: [f32; 4] = rgba([226, 182, 90], 1.0);
pub const MOOD_5: [f32; 4] = rgba([217, 121, 47], 1.0);
pub const LINE_LIGHT: [f32; 4] = rgba([29, 40, 64], 0.18);
pub const DOT_LIGHT: [f32; 4] = rgba([29, 40, 64], 0.26);
pub const HOVER_LIGHT: [f32; 4] = rgba([29, 40, 64], 0.06);
pub const LINE_DARK: [f32; 4] = rgba([220, 216, 206], 0.16);
pub const DOT_DARK: [f32; 4] = rgba([220, 216, 206], 0.2);
pub const HOVER_DARK: [f32; 4] = rgba([220, 216, 206], 0.07);
pub const MONTH_GIVRE_A: [f32; 4] = rgba([111, 147, 184], 1.0);
pub const MONTH_GIVRE_B: [f32; 4] = rgba([223, 233, 240], 1.0);
pub const MONTH_GIVRE_C: [f32; 4] = rgba([184, 199, 211], 1.0);
pub const MONTH_CAMELIA_A: [f32; 4] = rgba([180, 86, 107], 1.0);
pub const MONTH_CAMELIA_B: [f32; 4] = rgba([242, 201, 208], 1.0);
pub const MONTH_CAMELIA_C: [f32; 4] = rgba([122, 143, 106], 1.0);
pub const MONTH_BOURGEON_A: [f32; 4] = rgba([111, 156, 91], 1.0);
pub const MONTH_BOURGEON_B: [f32; 4] = rgba([233, 226, 166], 1.0);
pub const MONTH_BOURGEON_C: [f32; 4] = rgba([197, 138, 154], 1.0);
pub const MONTH_CERISIER_A: [f32; 4] = rgba([217, 138, 160], 1.0);
pub const MONTH_CERISIER_B: [f32; 4] = rgba([246, 223, 229], 1.0);
pub const MONTH_CERISIER_C: [f32; 4] = rgba([140, 171, 122], 1.0);
pub const MONTH_MUGUET_A: [f32; 4] = rgba([95, 154, 114], 1.0);
pub const MONTH_MUGUET_B: [f32; 4] = rgba([242, 240, 226], 1.0);
pub const MONTH_MUGUET_C: [f32; 4] = rgba([227, 193, 90], 1.0);
pub const MONTH_CERISE_A: [f32; 4] = rgba([200, 72, 63], 1.0);
pub const MONTH_CERISE_B: [f32; 4] = rgba([244, 217, 160], 1.0);
pub const MONTH_CERISE_C: [f32; 4] = rgba([79, 143, 106], 1.0);
pub const MONTH_OCEAN_A: [f32; 4] = rgba([47, 143, 163], 1.0);
pub const MONTH_OCEAN_B: [f32; 4] = rgba([241, 213, 138], 1.0);
pub const MONTH_OCEAN_C: [f32; 4] = rgba([239, 127, 94], 1.0);
pub const MONTH_TOURNESOL_A: [f32; 4] = rgba([224, 165, 44], 1.0);
pub const MONTH_TOURNESOL_B: [f32; 4] = rgba([122, 90, 46], 1.0);
pub const MONTH_TOURNESOL_C: [f32; 4] = rgba([93, 143, 79], 1.0);
pub const MONTH_RENTREE_A: [f32; 4] = rgba([181, 101, 47], 1.0);
pub const MONTH_RENTREE_B: [f32; 4] = rgba([231, 201, 138], 1.0);
pub const MONTH_RENTREE_C: [f32; 4] = rgba([91, 111, 143], 1.0);
pub const MONTH_CITROUILLE_A: [f32; 4] = rgba([201, 106, 43], 1.0);
pub const MONTH_CITROUILLE_B: [f32; 4] = rgba([91, 58, 82], 1.0);
pub const MONTH_CITROUILLE_C: [f32; 4] = rgba([224, 178, 58], 1.0);
pub const MONTH_BRUME_A: [f32; 4] = rgba([139, 90, 60], 1.0);
pub const MONTH_BRUME_B: [f32; 4] = rgba([201, 183, 154], 1.0);
pub const MONTH_BRUME_C: [f32; 4] = rgba([109, 127, 134], 1.0);
pub const MONTH_SAPIN_A: [f32; 4] = rgba([47, 107, 82], 1.0);
pub const MONTH_SAPIN_B: [f32; 4] = rgba([178, 58, 58], 1.0);
pub const MONTH_SAPIN_C: [f32; 4] = rgba([230, 197, 106], 1.0);
pub const SERIF: &str = "\"Newsreader Variable\", \"Iowan Old Style\", Georgia, serif";
pub const MONO: &str = "\"IBM Plex Mono\", ui-monospace, Menlo, monospace";
pub const HANDWRITING: &str = "Caveat";
pub const GRID_PX: u32 = 26;
pub const SPACE_SMALL_PX: u32 = 8;
pub const SPACE_MEDIUM_PX: u32 = 16;
pub const TARGET_PX: u32 = 44;
pub const RADIUS_SMALL_PX: u32 = 4;
pub const RADIUS_MEDIUM_PX: u32 = 8;
pub const TEXT_SMALL_PX: u32 = 13;
pub const TEXT_BODY_PX: u32 = 17;
pub const TEXT_TITLE_PX: u32 = 32;
pub const DUR_1_MS: u32 = 240;
pub const DUR_2_MS: u32 = 520;
pub const DUR_3_MS: u32 = 900;
pub const DUR_4_MS: u32 = 1400;
pub const DUR_COVER_MS: u32 = 600;
pub const DUR_CHECK_STROKE_MS: u32 = 90;
pub const DUR_CHECK_STRIKE_MS: u32 = 260;
pub const DUR_CHECK_ERASE_MS: u32 = 160;
pub const DUR_SEASON_MS: u32 = 2400;
pub const EASE_OUT: [f32; 4] = [0.16, 1.0, 0.3, 1.0];
pub const EASE_IN_OUT: [f32; 4] = [0.65, 0.0, 0.35, 1.0];
pub const SPRING_ZETA: f32 = 0.62;
pub const SPRING_OMEGA: f32 = 11.0;
pub const PANEL_SHADOW: &str = "0px 8px 26px 0px rgba(20, 23, 33, 0.3)";
