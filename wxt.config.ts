import { defineConfig } from "wxt";

export default defineConfig({
  manifest: {
    name: "B站观看足迹",
    short_name: "观看足迹",
    description: "在本地记录 B 站视频播放覆盖，并由用户选择是否附加到评论。",
    permissions: ["storage", "activeTab"],
    icons: {
      16: "icon-16.png",
      32: "icon-32.png",
      48: "icon-48.png",
      128: "icon-128.png"
    },
    action: {
      default_title: "B站观看足迹",
      default_icon: {
        16: "icon-16.png",
        32: "icon-32.png"
      }
    }
  }
});
