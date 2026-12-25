# Antigravity 全站测试：开跑步骤（给站长）

1. **先备份 E 盘。** 把 `E:\DBD-BoardGame-Web` 整个复制一份到别处。里面有没提交的改动，Turbo 模式不会拦 Antigravity 碰别的文件夹。
2. **建一个空的测试文件夹** `D:\claude-tmp\final-qa-3`，在 Antigravity 里把它作为单独的项目打开。D 盘最好有 20 GB 空位。
3. **只给这个项目开 Turbo。** 打开 Settings（设置）→ Projects（项目），选刚才的项目，把权限预设从 Inherit Global 改成 Turbo。全局设置不要改。
4. **加三条禁止规则**（找得到 Deny 列表就加，找不到可以跳过，任务书里也写了不许用）：
   - `command(git push)`
   - `command(git reset)`
   - `command(git clean)`
5. **发任务书。** 把 `Antigravity_全站测试任务书_2026-12-25.md` 拖进对话，再发下面这段：

> 按附件里的任务书做全站测试。先读完整份任务书，照第 1 节建好环境，确认版本号一致后，按第 6 节的顺序测。每测完一款立刻写记录。只写 D:\claude-tmp\final-qa-3 和 D:\claude-tmp\final-qa-3-data，不要碰其他文件夹。全程用中文。

6. **中途断了**（额度用完、电脑重启）：发一句「看 qa\进度.json，从没测完的那一款接着测」。
7. **测完以后**：把权限改回 Inherit Global，再把 `D:\claude-tmp\final-qa-3\qa` 里的 `总结.md`、`问题.md`、`进度.json` 发给我。我来核对哪些是真问题，再安排修。

电脑要一直开着，别让它睡眠。日本时间 4:45 到 5:45，它会自己停开浏览器。
