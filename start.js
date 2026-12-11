// The app's first file: what the phone kept is back in place (kept-storage.js)
// before any of the app's own modules load and read it.
import { startKeeping } from "./kept-storage.js";

startKeeping().then(() => import("./main.jsx"));
