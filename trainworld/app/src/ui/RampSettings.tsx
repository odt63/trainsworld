import { useState } from "preact/hooks";
import { activeRamps, officialRamps, rampKey, validRamps, type RampSettings } from "../game/rampSettings";
import { reloadIntoGame, saveSlotsState, saveThen, stayInSlot } from "../workers/clockSaves";

const fields = [
  ["minimum", "最短坡道（米/层）", 1, 2000, 1],
  ["target", "自动铺轨目标（米/层）", 1, 2000, 1],
  ["factor", "限速系数（km/h 每米）", 0.1, 10, "any"],
  ["height", "全网层高（米/层）", 1, 50, "any"],
] as const;

export function RampControls() {
  const [draft, setDraft] = useState(activeRamps);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const state = saveSlotsState.value;
  const blocked = !!state.viewing || !state.writable || !state.active;
  const valid = validRamps(draft);

  function apply(settings: RampSettings) {
    if (blocked || saving || !validRamps(settings)) return;
    setSaving(true);
    setError("");
    saveThen(() => {
      try {
        localStorage.setItem(rampKey, JSON.stringify(settings));
      } catch {
        stayInSlot();
        setSaving(false);
        setError("无法保存设置，请允许浏览器使用本地存储。");
        return;
      }
      reloadIntoGame({ save: false });
    }, reason => {
      setSaving(false);
      setError(reason);
    });
  }

  return <fieldset disabled={saving} style={{ minWidth: 0, border: "1px solid var(--rule)", borderRadius: 8, padding: 10 }}>
    <legend>普通铁路坡道</legend>
    {fields.map(([key, label, min, max, step]) =>
      <label key={key} class="game-mode">
        <span>{label}</span>
        <input type="number" style={{ width: "6em" }} min={min} max={max} step={step}
          value={Number.isFinite(draft[key]) ? draft[key] : ""}
          onInput={e => setDraft({ ...draft, [key]: e.currentTarget.valueAsNumber, fixed: draft.fixed || key !== "height" })} />
      </label>)}
    <p class="small muted">{draft.fixed ? "按目标长度铺轨，空间不足时缩短至最短值。" : "官方模式按设计速度计算坡长，目标值为下限。"}
      设置保存在此浏览器，应用时保存并重新载入游戏。</p>
    {!valid && <p role="alert">坡长须为 1–2000 米的整数，目标不能小于最短值。系数范围 0.1–10，层高范围 1–50 米。</p>}
    {blocked && <p>请先打开可写的本地存档。</p>}
    {error && <p role="alert">{error}</p>}
    <div class="save-files">
      <button class="btn text" disabled={blocked || !valid} onClick={() => apply(draft)}>应用并重载</button>
      <button class="btn text" disabled={blocked} onClick={() => apply(officialRamps)}>恢复官方默认值</button>
    </div>
  </fieldset>;
}
