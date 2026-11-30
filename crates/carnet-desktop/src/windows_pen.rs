//! GPUI livre les coordonnées via les événements souris promus par Windows. On lit la
//! pression dans le message WM_POINTER d'origine, pendant qu'il est encore disponible.
use gpui::Window;
use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use std::cell::Cell;
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM, LRESULT, WPARAM},
    UI::{
        Input::{
            GetCurrentInputMessageSource, IMDT_PEN, INPUT_MESSAGE_SOURCE,
            Pointer::{GetPointerPenInfo, POINTER_PEN_INFO},
        },
        Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
        WindowsAndMessaging::{
            PEN_MASK_PRESSURE, WM_NCDESTROY, WM_POINTERCAPTURECHANGED, WM_POINTERDOWN,
            WM_POINTERUP, WM_POINTERUPDATE,
        },
    },
};
thread_local! { static LAST:Cell<Option<(usize,f32)>>=const{Cell::new(None)}; }
fn handle(w: &Window) -> Option<HWND> {
    match HasWindowHandle::window_handle(w).ok()?.as_raw() {
        RawWindowHandle::Win32(h) => Some(h.hwnd.get() as HWND),
        _ => None,
    }
}
pub fn attach(w: &Window) {
    if let Some(hwnd) = handle(w) {
        // La fenêtre et la procédure appartiennent au même thread GPUI. Aucune donnée empruntée.
        unsafe {
            SetWindowSubclass(hwnd, Some(pointer), 1, 0);
        }
    }
}
unsafe extern "system" fn pointer(
    hwnd: HWND,
    msg: u32,
    wp: WPARAM,
    lp: LPARAM,
    id: usize,
    _: usize,
) -> LRESULT {
    match msg {
        WM_POINTERDOWN | WM_POINTERUPDATE => {
            let mut pen = POINTER_PEN_INFO::default();
            let valid = unsafe { GetPointerPenInfo((wp & 0xffff) as u32, &mut pen) } != 0
                && pen.penMask & PEN_MASK_PRESSURE != 0;
            LAST.set(valid.then_some((hwnd as usize, pen.pressure.min(1024) as f32 / 1024.)));
        }
        WM_POINTERUP | WM_POINTERCAPTURECHANGED => LAST.set(None),
        WM_NCDESTROY => {
            LAST.set(None);
            unsafe {
                RemoveWindowSubclass(hwnd, Some(pointer), id);
            }
        }
        _ => {}
    }
    unsafe { DefSubclassProc(hwnd, msg, wp, lp) }
}
pub fn pressure(w: &Window) -> Option<f32> {
    let hwnd = handle(w)? as usize;
    let mut source = INPUT_MESSAGE_SOURCE::default();
    if unsafe { GetCurrentInputMessageSource(&mut source) } == 0 || source.deviceType != IMDT_PEN {
        return None;
    }
    LAST.get().filter(|(h, _)| *h == hwnd).map(|(_, p)| p)
}
