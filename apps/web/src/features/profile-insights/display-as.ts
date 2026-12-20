export function displayAsLabel(value: unknown): string {
	switch (value) {
		case "resume":
			return "简历";
		case "interview":
			return "面试";
		case "portfolio":
			return "作品集";
		case "conversation":
			return "交流";
		default:
			return "其他场景";
	}
}
