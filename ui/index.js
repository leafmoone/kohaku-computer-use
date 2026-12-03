import { defineAsyncComponent } from "vue"
import { defineExtension } from "@kohakuterrarium/ui-sdk"
import HudOverlay from "./src/HudOverlay.js"
import { disposeCuStore, initCuStore } from "./src/store.js"

const LazyControlDeckTab = defineAsyncComponent(() =>
  import("./src/ControlDeckTab.js").then((mod) => mod.default || mod),
)

const LazySettingsView = defineAsyncComponent(() =>
  import("./src/SettingsView.js").then((mod) => mod.default || mod),
)

export default defineExtension((kt) => {
  const store = initCuStore(kt)
  kt.registerOverlay("hud", HudOverlay)
  kt.registerTab("deck", LazyControlDeckTab)
  kt.registerSettingsSection("preferences", LazySettingsView)
  kt.registerCommand("panic-lock", () => store.triggerPanic("shortcut_command"))
  kt.onDispose(() => {
    disposeCuStore(kt)
  })
})
