# 丹尼尔斯跑步法的 VDOT

VDOT 是从比赛距离和完赛时间反推的**跑步表现分数**。丹尼尔斯和吉尔伯特用同一条跑步经济性曲线来比较实战表现。名称源于 $\dot V\mathrm O_{2\max}$，其中 $V$ 上的点表示单位时间的摄氧量。实验室 VO₂max 来自气体代谢测试。跑步经济性、技术和比赛发挥都会影响实战成绩，因此 VO₂max 相近的两名跑者也可能得到不同的 VDOT。 [丹尼尔斯关于模型和名称的原文](https://www.runnersworld.com/advanced/a20825580/threshold-training-finding-your-vdot/) [V.O2 官方 FAQ](https://support.vdoto2.com/v-o2-faq/)

## 经典计算式

设比赛距离为 $d$ 米，完赛时间为 $t$ 分钟，平均速度 $v=d/t$，单位是米/分钟。将时间里的秒除以 60 后再相加，例如 49 分 30 秒写成 49.5 分钟。计算分三步。 [Daniels–Gilbert 公式的公开推导，图 3.1 与图 3.2](https://github.com/mekeetsa/vdot/blob/master/vdot-theory.pdf)

1. 估算以速度 $v$ 跑步时的摄氧需求 $C(v)$，单位为 mL/kg/min。

   $$C(v)=-4.60+0.182258v+0.000104v^2$$

2. 根据比赛持续时间估算相对强度 $F(t)$。它以小数表示，0.90 相当于模型中的 90%。$e$ 是自然指数的底数。

   $$F(t)=0.8+0.1894393e^{-0.012778t}+0.2989558e^{-0.1932605t}$$

3. 用摄氧需求除以相对强度，得到这场比赛对应的 VDOT。

   $$\operatorname{VDOT}(d,t)=\frac{C(d/t)}{F(t)}$$

在相同平均速度下，跑得越久，模型中的 $F(t)$ 越低，反推的 VDOT 越高。这个修正解释了为什么同样是 5:00/公里，维持 50 分钟比维持 25 分钟对应更高的 VDOT。公式系数核对自丹尼尔斯署名文章页面内嵌的计算器和公开推导。丹尼尔斯把早期 VDOT 表追溯到他与吉尔伯特的 *Oxygen Power*，本次未核到原著的公式页。 [署名文章及内嵌计算器](https://coacheseducation.com/endur/jack-daniels-nov-00.php) [作者对表格来源的说明](https://www.runnersworld.com/advanced/a20825580/threshold-training-finding-your-vdot/) [公开推导](https://github.com/mekeetsa/vdot)

## 算例：10 公里 50 分钟

$v=10\,000\div50=200$ 米/分钟。代入得到 $C(200)=36.0116$ mL/kg/min，$F(50)\approx0.900019$，相除得到 **VDOT ≈ 40.012**。官网输入 `10K` 和 `00:50:00` 后显示 **40.0**。 [V.O2 官方计算器](https://vdoto2.com/calculator)

## 怎么算等效成绩和训练配速？

**等效成绩**沿用同一个 VDOT，换入目标距离，反求完赛时间。可用二分法求解 $\operatorname{VDOT}(d_{\mathrm{目标}},t)=\operatorname{VDOT}_{\mathrm{原成绩}}$，最后再把时间取整到秒。以上例为起点，经典公式保留原始分数时算得 5 公里 **24:06**、半马 **1:50:52**、全马 **3:49:34**。官方计算器对应显示 **24:07**、**1:50:57**、**3:49:39**。这三个例子相差 1–5 秒，具体差异来源未核实。 [V.O2 官方计算器](https://vdoto2.com/calculator) [官方等效成绩说明](https://news.vdoto2.com/2022/03/equivalent-performances/)

丹尼尔斯认为，VDOT 最适合且较准确的比赛时长约为 **3 分半到 3 小时半**。输入近期有代表性的实战成绩，优先选路况和天气较好的比赛。等效成绩还受目标距离的专项训练影响。上述全马算例超过作者给出的时长上沿，实际目标需结合长距离训练表现判断。 [丹尼尔斯对适用时长与赛况的说明](https://www.runnersworld.com/advanced/a20825580/threshold-training-finding-your-vdot/) [官方等效成绩说明](https://news.vdoto2.com/2022/03/equivalent-performances/)

**训练配速**由 VDOT 对应到不同训练强度。同样用 10 公里 50 分钟作为输入，官方计算器给出以下每公里配速。 [V.O2 官方计算器](https://vdoto2.com/calculator) [官方训练强度说明](https://news.vdoto2.com/2022/06/getting-to-know-your-pacing-needs/) [丹尼尔斯第四版训练示例](https://us.humankinetics.com/blogs/excerpt/sample-running-program-from-daniels-running-formula)

- **E 轻松跑**约 6:07–6:43，用于有氧积累和恢复。
- **M 马拉松配速**约 5:27，用于练习马拉松节奏。
- **T 阈值跑**约 5:06，用于训练可持续的较高强度。
- **I 间歇跑**约 4:42，用于刺激最大摄氧能力。
- **R 重复跑**约 4:27，用于练习速度和跑步经济性，通常以较短分段完成。

V.O2 曾更新 VDOT 低于 39 的 E、T、I 和 R 配速算法，比赛成绩对应的 VDOT 保持同一计算口径。复算分数和复现官方训练配速是两个不同的问题。 [V.O2 官方配速更新说明](https://news.vdoto2.com/2019/08/updated-vdot-paces-39-for-greater-accuracy/)
