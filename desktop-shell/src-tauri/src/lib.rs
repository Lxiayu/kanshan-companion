use tauri::{
    menu::{MenuBuilder, MenuItem},
    tray::{TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};

fn route_for_target(target: &str) -> Option<&'static str> {
    match target {
        "today" => Some("/"),
        "learn" => Some("/chat"),
        "review" => Some("/reviews"),
        "focus" => Some("/focus"),
        _ => None,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum PetPanelSide {
    Left,
    Right,
    Top,
    Bottom,
}

fn pet_panel_placement(
    pet_position: (i32, i32),
    pet_size: (u32, u32),
    panel_size: (u32, u32),
    work_area: (i32, i32, u32, u32),
) -> (PetPanelSide, i32, i32) {
    let gap = 12;
    let (pet_x, pet_y) = pet_position;
    let (pet_width, pet_height) = (pet_size.0 as i32, pet_size.1 as i32);
    let (panel_width, panel_height) = (panel_size.0 as i32, panel_size.1 as i32);
    let (work_x, work_y, work_width, work_height) = work_area;
    let work_right = work_x + work_width as i32;
    let work_bottom = work_y + work_height as i32;
    let spaces = [
        (PetPanelSide::Left, pet_x - work_x),
        (PetPanelSide::Right, work_right - (pet_x + pet_width)),
        (PetPanelSide::Top, pet_y - work_y),
        (PetPanelSide::Bottom, work_bottom - (pet_y + pet_height)),
    ];
    let side = if spaces[0].1 >= panel_width + gap {
        PetPanelSide::Left
    } else if spaces[1].1 >= panel_width + gap {
        PetPanelSide::Right
    } else if spaces[2].1 >= panel_height + gap {
        PetPanelSide::Top
    } else if spaces[3].1 >= panel_height + gap {
        PetPanelSide::Bottom
    } else {
        spaces.iter().copied().max_by_key(|(_, space)| *space).map(|(side, _)| side).unwrap_or(PetPanelSide::Top)
    };
    let (x, y) = match side {
        PetPanelSide::Left => (pet_x - panel_width - gap, pet_y + (pet_height - panel_height) / 2),
        PetPanelSide::Right => (pet_x + pet_width + gap, pet_y + (pet_height - panel_height) / 2),
        PetPanelSide::Top => (pet_x + (pet_width - panel_width) / 2, pet_y - panel_height - gap),
        PetPanelSide::Bottom => (pet_x + (pet_width - panel_width) / 2, pet_y + pet_height + gap),
    };
    let max_x = (work_right - panel_width).max(work_x);
    let max_y = (work_bottom - panel_height).max(work_y);
    (side, x.clamp(work_x, max_x), y.clamp(work_y, max_y))
}

#[tauri::command]
fn open_main_window(app: tauri::AppHandle, target: String) {
    let Some(route) = route_for_target(&target) else {
        return;
    };
    if let Some(panel) = app.get_webview_window("pet-panel") {
        let _ = panel.hide();
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
        let _ = window.emit("pet:navigate", route);
    }
}

#[tauri::command]
fn hide_pet(app: tauri::AppHandle) {
    if let Some(panel) = app.get_webview_window("pet-panel") {
        let _ = panel.hide();
    }
    if let Some(pet) = app.get_webview_window("pet") {
        let _ = pet.hide();
    }
}

#[tauri::command]
fn toggle_pet_panel(app: tauri::AppHandle) {
    let Some(pet) = app.get_webview_window("pet") else { return };
    let Some(panel) = app.get_webview_window("pet-panel") else { return };
    if panel.is_visible().unwrap_or(false) {
        let _ = panel.hide();
        return;
    }
    let Ok(position) = pet.outer_position() else { return };
    let Ok(size) = pet.inner_size() else { return };
    let work_area = pet.current_monitor().ok().flatten().map(|monitor| {
        let area = monitor.work_area();
        (area.position.x, area.position.y, area.size.width, area.size.height)
    }).unwrap_or((0, 0, 1920, 1080));
    let (_, x, y) = pet_panel_placement(
        (position.x, position.y),
        (size.width, size.height),
        (300, 220),
        work_area,
    );
    let _ = panel.set_position(PhysicalPosition::new(x, y));
    let _ = panel.set_size(PhysicalSize::new(300u32, 220u32));
    let _ = panel.show();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .setup(|app| {
      WebviewWindowBuilder::new(
        app,
        "pet",
        WebviewUrl::App("index.html?pet=1".into()),
      )
      .title("看山")
      .inner_size(160.0, 168.0)
      .min_inner_size(160.0, 168.0)
      .max_inner_size(160.0, 168.0)
      .resizable(false)
      .decorations(false)
      .transparent(true)
      .shadow(false)
      .focusable(false)
      .accept_first_mouse(true)
      .always_on_top(true)
      .skip_taskbar(true)
      .focused(false)
      .visible(true)
      .build()?;

      WebviewWindowBuilder::new(
        app,
        "pet-panel",
        WebviewUrl::App("index.html?pet=1&panel=1".into()),
      )
      .title("看山快捷操作")
      .inner_size(300.0, 220.0)
      .min_inner_size(300.0, 220.0)
      .max_inner_size(300.0, 220.0)
      .resizable(false)
      .decorations(false)
      .transparent(true)
      .shadow(false)
      .accept_first_mouse(true)
      .always_on_top(true)
      .skip_taskbar(true)
      .focused(false)
      .visible(false)
      .build()?;

      let show = MenuItem::with_id(app, "show", "显示主窗口", true, None::<&str>)?;
      let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
      let menu = MenuBuilder::new(app).items(&[&show, &quit]).build()?;
      TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .tooltip("看山学伴")
        .on_menu_event(|app, event| match event.id().as_ref() {
          "show" => {
            if let Some(window) = app.get_webview_window("main") {
              let _ = window.show();
              let _ = window.set_focus();
            }
          }
          "quit" => app.exit(0),
          _ => {}
        })
        .on_tray_icon_event(|tray, event| {
          if let TrayIconEvent::Click { button, .. } = event {
            if button == tauri::tray::MouseButton::Left {
              let app = tray.app_handle();
              if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
              }
            }
          }
        })
        .build(app)?;
      Ok(())
    })
    .on_window_event(|window, event| {
      if window.label() == "main" {
        if let WindowEvent::CloseRequested { api, .. } = event {
          api.prevent_close();
          let _ = window.hide();
        }
      }
    })
    .invoke_handler(tauri::generate_handler![open_main_window, toggle_pet_panel, hide_pet])
    .run(tauri::generate_context!())
    .expect("error while running 看山学伴");
}

#[cfg(test)]
mod tests {
    use super::{pet_panel_placement, route_for_target, PetPanelSide};

    #[test]
    fn companion_targets_map_to_allowed_routes() {
        assert_eq!(route_for_target("today"), Some("/"));
        assert_eq!(route_for_target("learn"), Some("/chat"));
        assert_eq!(route_for_target("review"), Some("/reviews"));
        assert_eq!(route_for_target("focus"), Some("/focus"));
    }

    #[test]
    fn unknown_companion_target_is_rejected() {
        assert_eq!(route_for_target("settings"), None);
        assert_eq!(route_for_target(""), None);
    }

    #[test]
    fn pet_panel_opens_left_of_right_edge_pet() {
        let (side, x, y) = pet_panel_placement((1200, 700), (160, 168), (300, 220), (0, 0, 1440, 900));
        assert_eq!(side, PetPanelSide::Left);
        assert_eq!(x, 888);
        assert!(y >= 0 && y + 220 <= 900);
    }

    #[test]
    fn pet_panel_opens_right_of_left_edge_pet() {
        let (side, _, _) = pet_panel_placement((18, 700), (160, 168), (300, 220), (0, 0, 1440, 900));
        assert_eq!(side, PetPanelSide::Right);
    }

    #[test]
    fn pet_panel_opens_below_when_horizontal_space_is_tight() {
        let (side, _, _) = pet_panel_placement((250, 20), (28, 148), (300, 220), (0, 0, 500, 600));
        assert_eq!(side, PetPanelSide::Bottom);
    }
}
