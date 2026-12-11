// Installed app on a computer (Trae, 12/11/26): the app's icon always opens /mobile, the start page in the manifest,
// because that is what an iPhone home-screen icon should open. On a Windows PC or a Mac, the installed app (Edge or Chrome
// "Install", taskbar or Dock icon) should open the person's normal computer start page instead.
//
// It runs before first paint, from the root layout, so the phone tiles never flash. Only when ALL of these are true:
//   - the page is /mobile, opened as a full page load (an app launch or a refresh, never a click inside the app)
//   - it is running as the installed app (display-mode standalone / window-controls-overlay / minimal-ui). Asked
//     positively: a browser window in full screen (Mac full screen, F11) reports display-mode fullscreen, not
//     browser, and must keep the tiles (found live 12/11/26 on the Mac Studio's full-screen Chrome)
//   - the main pointer is a mouse or trackpad that can hover, so not a phone, an iPad or a touch tablet
// "/" sends the person on to their own landing page (Settings -> Users), the same place signing in lands.
// /mobile?stay=1 skips it, for anyone who wants the tiles on a computer.
// The manifest's start_url stays /mobile on purpose: changing it changes the app's identity, which would break the
// icons people have already installed.
export const desktopAppStartScript = `(function(){try{
if(location.pathname!=='/mobile'||/[?&]stay=1/.test(location.search))return;
if(!window.matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay), (display-mode: minimal-ui)').matches)return;
if(!window.matchMedia('(pointer: fine) and (hover: hover)').matches)return;
location.replace('/');
}catch(e){}})();`
