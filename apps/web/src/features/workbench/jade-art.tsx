import { useId, type ReactNode } from "react";

type JadeArtworkProps = {
	className?: string;
};

export type JadeToolName = "reading" | "resume" | "interview" | "facts" | "board" | "feedback";
export type JadeTabName = "home" | "reading" | "resume" | "my";

type JadeToolArtProps = JadeArtworkProps & {
	name: JadeToolName | JadeTabName;
};

const toolArtwork = {
	home: (
		<>
			<path d="M10 24 28 9l18 15v20a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4Z" fill="#88cfb6" />
			<path
				d="M6 25 25 8q3-3 6 0l19 17"
				fill="none"
				stroke="#187460"
				strokeWidth="6"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			<path d="M16 26 28 15l12 11v22H16Z" fill="#176351" />
			<path d="M23 48V35q0-5 5-5t5 5v13" fill="#ffe0a1" />
			<circle cx="46" cy="13" r="5" fill="#ffc34d" />
		</>
	),
	my: (
		<>
			<circle cx="28" cy="28" r="22" fill="#99d7c3" />
			<circle cx="28" cy="20" r="10" fill="#187460" />
			<path d="M10 42q3-11 18-11t18 11a24 24 0 0 1-36 0" fill="#176351" />
			<path d="M21 32q7 10 14 0" fill="#fff" />
			<circle cx="44" cy="39" r="8.5" fill="#ffcc63" stroke="#fff" strokeWidth="2" />
			<path
				d="m40 39 3 3 5-6"
				stroke="#805510"
				strokeWidth="2.5"
				fill="none"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</>
	),
	reading: (
		<>
			<path d="m11 10 28 4-5 34-27-4Z" fill="#86ceaf" />
			<rect x="13" y="6" width="28" height="38" rx="5" fill="#176351" />
			<path d="M20 15h14M20 21h9m-9 6h6" stroke="#ebf8f2" strokeLinecap="round" strokeWidth="2.5" />
			<circle cx="36" cy="34" r="9" fill="#ffcd64" stroke="#fff" strokeWidth="2.3" />
			<path d="m42 41 6 6" stroke="#0b5041" strokeWidth="4.2" strokeLinecap="round" />
			<path
				d="m32 34 3 3 5-6"
				fill="none"
				stroke="#995603"
				strokeWidth="2.1"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</>
	),
	resume: (
		<>
			<rect x="6" y="11" width="32" height="36" rx="5" transform="rotate(-8 22 29)" fill="#87cbbb" />
			<rect x="14" y="6" width="31" height="39" rx="5" fill="#26887c" />
			<circle cx="24" cy="17" r="4.2" fill="#f8fdf9" />
			<path d="M18 27q0-7 6-7t6 7Z" fill="#fff" />
			<path d="M34 17h5m-5 6h5m-19 10h16m-16 6h10" stroke="#e5f6ee" strokeLinecap="round" strokeWidth="2.3" />
			<path d="m33 40 11-14q2-3 5 0t1 5L38 45l-7 3Z" fill="#fcc04c" />
			<path d="m33 40 5 5-7 3Z" fill="#fce1ac" />
		</>
	),
	interview: (
		<>
			<rect x="13" y="15" width="37" height="27" rx="8" fill="#9dcabe" />
			<path d="M35 40h10v10Z" fill="#9dcabe" />
			<rect x="5" y="8" width="37" height="28" rx="8" fill="#277766" />
			<path d="M12 31h13L12 44Z" fill="#277766" />
			<path d="M14 20v4m6-9v14m6-11v9m6-7v4" stroke="white" strokeWidth="2.7" strokeLinecap="round" />
			<circle cx="42" cy="12" r="5.5" fill="#f9c95f" />
		</>
	),
	facts: (
		<>
			<path d="M11 8h26q5 0 5 5v31l-15-6-16 6Z" fill="#4f9b95" />
			<path d="M17 13h27v36l-13-6-14 6Z" fill="#8ed4c3" />
			<path d="M26 9c1.8 11.5 5.6 15 15 16-9 2-13 6-15 16-2-10-5.8-14-15-16 9.2-1 13-4.5 15-16Z" fill="#fff" />
			<path d="m42 4 2.8 6 6.2 3-6.2 2.8L42 22l-2.8-6.2L33 13l6.2-3Z" fill="#f4b34a" />
		</>
	),
	board: (
		<>
			<rect x="5" y="10" width="45" height="35" rx="6" fill="#92cbb8" />
			<rect x="5" y="7" width="45" height="35" rx="6" fill="#19796b" />
			<path d="M12 14h9m5 0h4" strokeLinecap="round" strokeWidth="2" stroke="#d5eee6" />
			<rect x="11" y="20" width="9" height="10" rx="2" fill="#f8fdf9" />
			<rect x="23" y="20" width="9" height="15" rx="2" fill="#aae0d1" />
			<rect x="35" y="20" width="9" height="7" rx="2" fill="#ffc655" />
			<circle cx="43" cy="40" r="8" fill="#fff" />
			<path d="m39 40 3 3 5-6" stroke="#0b5c50" fill="none" strokeLinecap="round" strokeWidth="2.2" />
		</>
	),
	feedback: (
		<>
			<path d="M8 10h40v34H8Z" fill="#f1bb5d" />
			<rect x="6" y="12" width="43" height="33" rx="4" fill="#ffd578" />
			<path d="m6 16 22 16 21-16" stroke="#f6b643" strokeWidth="5" fill="none" />
			<rect x="13" y="6" width="29" height="29" rx="4" fill="#fffbf4" />
			<path d="M20 13h15m-15 6h10" stroke="#317964" strokeWidth="2.7" strokeLinecap="round" />
			<path fill="#efaa3d" d="m6 17 22 15 21-15v24q0 4-4 4H10q-4 0-4-4Z" />
			<path fill="#f9c661" d="m6 41 21-14 22 14q0 4-5 4H11q-5 0-5-4Z" />
			<circle cx="44" cy="12" r="6" fill="#147460" />
		</>
	),
} satisfies Record<JadeToolName | JadeTabName, ReactNode>;

export function JadeToolArt({ className, name }: JadeToolArtProps) {
	return (
		<svg viewBox="0 0 56 56" className={className} aria-hidden="true" focusable="false">
			{toolArtwork[name]}
		</svg>
	);
}

export function JadeSwash({ className }: JadeArtworkProps) {
	return (
		<svg viewBox="0 0 220 20" preserveAspectRatio="none" className={className} aria-hidden="true" focusable="false">
			<g fill="currentColor">
				<path d="M1 12Q86-3 213 5l6 8Q117 9 4 20Z" opacity=".75" />
				<path d="M8 8Q132-3 217 7Q112 4 11 14Z" opacity=".8" />
			</g>
		</svg>
	);
}

export function JadeTrails({ className }: JadeArtworkProps) {
	return (
		<svg
			viewBox="0 0 870 355"
			fill="none"
			className={className}
			aria-hidden="true"
			focusable="false"
			preserveAspectRatio="none"
		>
			<path d="M-80 410Q213 331 410 188T924 -37V397Z" fill="var(--illustration)" opacity=".28" />
			<path d="M-12 391Q194 382 451 223T923 2L928 388Z" fill="var(--illustration)" opacity=".4" />
			<path d="M-60 401Q222 373 451 223T923 2" stroke="var(--illustration)" strokeWidth="2" opacity=".75" />
			<path
				d="M920 280C650 363 231 305 360 99Q444 -43 778 43"
				stroke="#7dbea4"
				strokeWidth="1.2"
				strokeDasharray="3 7"
				opacity=".42"
			/>
			<g stroke="#73baa7" strokeWidth="1.5" opacity=".56">
				<path d="M318 81h14m-7-7v14M821 216h12m-6-6v12" />
			</g>
			<circle cx="805" cy="60" r="39" fill="var(--illustration)" opacity=".18" />
		</svg>
	);
}

export function JadePen({ className }: JadeArtworkProps) {
	const gradientPrefix = useId();
	const metalGradientId = `${gradientPrefix}-metal`;
	const paintGradientId = `${gradientPrefix}-paint`;

	return (
		<svg viewBox="0 0 156 222" className={className} aria-hidden="true" focusable="false">
			<defs>
				<linearGradient id={metalGradientId} x2="1" y2="0">
					<stop stopColor="#144439" />
					<stop offset=".24" stopColor="#1a6456" />
					<stop offset=".5" stopColor="#388f79" />
					<stop offset=".83" stopColor="#135549" />
					<stop offset="1" stopColor="#113c38" />
				</linearGradient>
				<linearGradient id={paintGradientId} x2="1" y2="0">
					<stop stopColor="#e59420" />
					<stop offset=".16" stopColor="#ffbe36" />
					<stop offset=".36" stopColor="#ffe69a" />
					<stop offset=".62" stopColor="#ffd267" />
					<stop offset=".87" stopColor="#f8ab2f" />
					<stop offset="1" stopColor="#e29223" />
				</linearGradient>
			</defs>
			<g transform="translate(126 19) rotate(31)">
				<path d="M-17 27h34l-.8 123-5 23H-11l-5.5-23Z" fill={`url(#${paintGradientId})`} />
				<path d="M-9 26h2l.5 122h-2Z" fill="#ffeca8" opacity=".8" />
				<rect x="-18.5" y="0" width="37" height="59" rx="6" fill={`url(#${metalGradientId})`} />
				<ellipse cy="3" rx="17.5" ry="3.5" fill="#5eab8d" />
				<path d="M-18 55h36v4h-36Z" fill="#0e5746" />
				<path d="M-11 11h6l-1 52q-3 4-5-2Z" fill="#84c9aa" opacity=".8" />
				<path d="M-16.5 148q16.5 4 33 0l-5 25h-23Z" fill={`url(#${metalGradientId})`} />
				<path d="M-8 173H8v16l-16 6Z" fill="#db8521" />
				<path d="m-8 186 16-6v9l-16 6Z" fill="#ffcd50" />
				<path d="M-16.5 146q16 3 33 0" stroke="#fffff3" strokeWidth="2" opacity=".65" />
			</g>
		</svg>
	);
}
