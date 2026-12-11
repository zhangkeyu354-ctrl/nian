/**
 * 主题字库（2026-12-11，用户提议：基础牌库＋房主勾选主题，按比例加入）。
 * 词表由 Claude 手写草稿，translation 无关；用户过目前标 DRAFT。
 * 每个条目是 1～3 个字，抽中就整个放进牌堆，保证拿到能直接用。
 */
export const PACK_IDS = ["animal", "body", "food", "adj", "action", "people", "mood", "net", "poem"] as const;
export type PackId = (typeof PACK_IDS)[number];
/** 每个主题字库放进一副牌的张数 */
export const PACK_TILES = 16;
/** 最多同时选几个主题字库 */
export const MAX_PACKS = 3;
export const PACK_STATUS = "DRAFT" as const;

const P = (s: string) => s.split(" ").filter(Boolean);
export const PACKS: Record<PackId, { name: string; sample: string; entries: readonly string[] }> = {
  animal: { name: "动物", sample: "猫 狗 熊猫", entries: P("猫 狗 猪 牛 羊 马 鸡 鸭 鱼 鸟 虎 熊 猴 兔 鼠 蛇 龙 狼 熊猫 老虎 小狗 小猫 猴子 兔子 老鼠 狮子 大象 蝴蝶 蚂蚁 青蛙 鸽子 乌龟 企鹅 恐龙 海豚 公鸡 母鸡 绵羊 骆驼 孔雀 狐狸 松鼠") },
  body: { name: "身体部位", sample: "头 手 屁股", entries: P("头 手 脚 脸 眼 嘴 鼻 耳 心 肚 腿 牙 毛 腰 背 胸 屁股 脑袋 眼睛 鼻子 耳朵 嘴巴 肚子 头发 手指 脖子 肩膀 膝盖 胳膊 眉毛 舌头 心脏 骨头 皮肤 脚丫 肚脐") },
  food: { name: "吃货", sample: "饭 奶茶 火锅", entries: P("饭 面 米 肉 菜 蛋 汤 茶 酒 糖 奶 瓜 包子 饺子 面条 米饭 鸡蛋 火锅 烧烤 可乐 奶茶 西瓜 苹果 香蕉 蛋糕 薯条 汉堡 豆腐 辣条 咖啡 牛奶 零食 炸鸡 葡萄 草莓 馒头 烤鸭") },
  adj: { name: "颜色形容", sample: "红 胖 可爱", entries: P("红 黄 蓝 绿 白 黑 胖 瘦 高 矮 美 丑 帅 臭 香 甜 苦 酸 辣 冷 热 快 慢 软 硬 漂亮 可爱 厉害 聪明 奇怪 温柔 安静 干净 简单 舒服 粉色 紫色") },
  action: { name: "动作", sample: "跑 睡觉 唱歌", entries: P("跑 跳 走 吃 喝 睡 哭 笑 打 骂 唱 飞 爬 坐 站 躺 抱 亲 推 拉 洗 买 卖 玩 写 画 读 听 等 找 睡觉 吃饭 洗澡 唱歌 跳舞 跑步 游泳 逛街 打架 发呆") },
  people: { name: "人物称呼", sample: "妈妈 老板 宝宝", entries: P("爸 妈 哥 姐 弟 妹 爷 奶 爸爸 妈妈 哥哥 姐姐 弟弟 妹妹 爷爷 奶奶 老师 同学 老板 老公 老婆 宝宝 朋友 医生 警察 美女 帅哥 邻居 室友 网友 校长 主播 儿子 女儿") },
  mood: { name: "情绪", sample: "爱 开心 尴尬", entries: P("爱 恨 怕 喜 怒 乐 气 烦 急 慌 哭 笑 开心 难过 生气 害怕 紧张 激动 无聊 尴尬 委屈 感动 讨厌 喜欢 想念 后悔 伤心 幸福 孤独 快乐 害羞") },
  net: { name: "网络流行语", sample: "摸鱼 躺平 吃瓜", entries: P("摸鱼 躺平 内卷 吃瓜 打工 干饭 上头 破防 下头 摆烂 整活 种草 安利 真香 离谱 绝了 打卡 狗粮 单身狗 柠檬精 吃土 剁手 熬夜 秃头 佛系 杠精 网红 点赞 社恐 社牛 凡尔赛 绝绝子 打工人") },
  poem: { name: "文艺", sample: "风 花 明月", entries: P("风 花 雪 月 山 水 云 雨 春 秋 梦 诗 酒 江 湖 天涯 明月 清风 落花 流水 人间 岁月 远方 星辰 黄昏 故乡 相思 孤舟 烟雨 青山 桃花 归来 长安 少年 晚风 星河") },
};
