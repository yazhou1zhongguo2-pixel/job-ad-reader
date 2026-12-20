import { expect, it } from "vite-plus/test";
import { displayAsLabel } from "./display-as";

it.each([
	["resume", "简历"],
	["interview", "面试"],
	["portfolio", "作品集"],
	["conversation", "交流"],
])("labels %s in Chinese", (value, label) => expect(displayAsLabel(value)).toBe(label));

it("handles unrecognized values safely", () => {
	expect(displayAsLabel("unexpected-enum")).toBe("其他场景");
	expect(displayAsLabel(null)).toBe("其他场景");
});
