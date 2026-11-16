/** Position presets. Choosing one fills hours, max, pay rule and holiday region; all stay editable per person. */
export type PositionPreset = { code: string; normal: number; max: number; rule: "payperiod" | "month"; region: "DE" | "US" };

export const POSITIONS: PositionPreset[] = [
  { code: "LN 38.5", normal: 38.5, max: 38.5, rule: "month", region: "DE" },
  { code: "LN 30", normal: 30, max: 30, rule: "month", region: "DE" },
  { code: "RFT 40", normal: 40, max: 48, rule: "payperiod", region: "US" },
  { code: "RPT 20", normal: 20, max: 39, rule: "payperiod", region: "US" },
  { code: "Flex 20", normal: 20, max: 39, rule: "payperiod", region: "US" },
  { code: "Flex 10", normal: 10, max: 39, rule: "payperiod", region: "US" },
  { code: "Flex 0", normal: 0, max: 39, rule: "payperiod", region: "US" },
];
