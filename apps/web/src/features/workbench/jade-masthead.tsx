import { useId, type ReactNode } from "react";
import { JadeToolArt, JadeTrails, type JadeToolName } from "./jade-art";
import { PageHeader } from "@/components/layout/page-header";

type Scene = JadeToolName | "archive";

/** Illustrations are decorative. Keep all instructions, links and state in the DOM. */
function DeskScene({ tool }: { tool: Scene }) {
	const id = useId();
	const ink = `url(#${id}-ink)`;
	const amber = `url(#${id}-amber)`;
	const card = `url(#${id}-card)`;
	const mint = `url(#${id}-mint)`;
	const rule = "var(--sheetrule)";
	const line = "var(--sheetnote)";
	return (
		<svg
			aria-hidden="true"
			focusable="false"
			className="jade-scene"
			viewBox="0 0 360 184"
			fill="none"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<defs>
				<linearGradient id={id + "-ink"} x2="0.8" y2="1">
					<stop stopColor="#329e87" />
					<stop offset=".55" stopColor="#167361" />
					<stop offset="1" stopColor="#084e45" />
				</linearGradient>
				<linearGradient id={id + "-amber"} x2="0.35" y2="1">
					<stop stopColor="#ffe8a8" />
					<stop offset=".42" stopColor="#ffca59" />
					<stop offset="1" stopColor="#eda330" />
				</linearGradient>
				<linearGradient id={id + "-mint"} x2="0.6" y2="1">
					<stop stopColor="#c3eedb" />
					<stop offset="1" stopColor="#65b69c" />
				</linearGradient>
				<linearGradient id={id + "-card"} x2="0.5" y2="1">
					<stop stopColor="var(--sheet)" />
					<stop offset="1" stopColor="var(--lb-paper-soft)" />
				</linearGradient>
			</defs>
			<ellipse cx="183" cy="160" rx="118" ry="9" fill="#135945" opacity=".1" />
			<g className="jade-scene-object">
				{tool === "reading" && (
					<>
						<rect x="80" y="36" width="146" height="121" rx="12" fill={mint} transform="rotate(-13 153 96)" />
						<g transform="rotate(-5 178 90)">
							<rect x="104" y="26" width="152" height="132" rx="11" fill={ink} />
							<rect x="108" y="20" width="152" height="132" rx="11" fill={card} stroke={rule} />
							<path d="M130 42h64" stroke="var(--sheetaccent)" strokeWidth="8" />
							<path d="M130 62h105m-105 14h76m-76 34h97m-97 14h61" stroke={line} strokeWidth="4.5" opacity=".38" />
							<path d="M128 93h94" stroke={amber} strokeWidth="12" />
							<path d="M131 93h76" stroke="#89580e" strokeWidth="3" opacity=".6" />
							<path d="M223 19h17v28l-9-6-8 6Z" fill={amber} />
						</g>
						<path d="m256 116 36 35" stroke="#154c42" strokeWidth="17" />
						<path d="m267 126 25 25" stroke={ink} strokeWidth="18" />
						<circle cx="236" cy="94" r="39" stroke={ink} strokeWidth="9" fill="#afe7d8" fillOpacity=".45" />
						<circle cx="236" cy="94" r="33" stroke="#fff" strokeOpacity=".9" strokeWidth="2" />
						<path d="m223 93 9 10 18-21" stroke="#095344" strokeWidth="7" />
						<path d="m271 128-4 4" stroke="#ffce61" strokeWidth="7" />
					</>
				)}
				{tool === "resume" && (
					<>
						<rect x="88" y="30" width="136" height="124" rx="10" fill={ink} transform="rotate(-12 156 92)" />
						<rect x="103" y="27" width="140" height="127" rx="10" fill={mint} transform="rotate(-5 173 86)" />
						<g transform="rotate(6 191 90)">
							<rect x="122" y="18" width="143" height="140" rx="10" fill={card} stroke={rule} />
							<circle cx="159" cy="58" r="23" fill={mint} />
							<circle cx="159" cy="52" r="8" fill="#13715f" />
							<path d="M144 75c1-19 29-19 30 0q-14 13-30 0" fill={ink} />
							<path d="M197 47h45" stroke="var(--sheetaccent)" strokeWidth="7" />
							<path
								d="M197 62h32m-32 11h22m-83 39h92m-92 13h65m-65 13h83"
								stroke={line}
								strokeWidth="4.5"
								opacity=".42"
							/>
							<path d="M136 96h48" stroke={amber} strokeWidth="7" />
						</g>
						<g transform="translate(289 48) rotate(35)">
							<path d="M0 0h20v103L10 126 0 103Z" fill={amber} />
							<path d="M0 5Q0-3 10-3T20 5v16H0Z" fill={ink} />
							<path d="M0 103h20l-10 23Z" fill="#ffe8ba" />
							<path d="M6 117h8l-4 9Z" fill="#144e43" />
							<path d="M5 28v68" stroke="#ffecb5" strokeWidth="4" />
						</g>
					</>
				)}
				{tool === "interview" && (
					<>
						<g transform="rotate(7 223 91)">
							<rect x="145" y="47" width="151" height="99" rx="24" fill={mint} />
							<path d="M239 138h33v29Z" fill="#73bca5" />
						</g>
						<g transform="rotate(-6 144 82)">
							<path d="M66 49q0-22 23-22h114q23 0 23 23v51q0 22-23 22h-76l-37 26 4-26h-5q-23 0-23-22Z" fill="#0d5145" />
							<path
								d="M66 44q0-22 23-22h114q23 0 23 23v51q0 22-23 22h-77l-36 26 4-26h-5q-23 0-23-22Z"
								fill={ink}
								stroke="#5bb49c"
							/>
							<path
								d="M91 67v6m12-15v24m12-35v45m12-36v27m12-40v54m12-36v18m12-27v36m12-27v18m12-14v10"
								stroke="#edfff8"
								strokeWidth="6"
							/>
						</g>
						<g transform="rotate(5 233 118)">
							<path
								d="M177 97q0-16 17-16h87q18 0 18 17v30q0 16-18 16h-6l3 19-28-19h-56q-17 0-17-16Z"
								fill={card}
								stroke={rule}
							/>
							<circle cx="202" cy="111" r="6" fill="#56b899" />
							<path d="M218 105h61m-61 14h43" stroke="var(--sheetaccent)" strokeWidth="5" />
						</g>
						<circle cx="236" cy="36" r="20" fill={amber} stroke="var(--sheet)" strokeWidth="3" />
						<path d="m228 36 6 6 11-13" stroke="#7c520e" strokeWidth="4" />
					</>
				)}
				{tool === "facts" && (
					<>
						<g transform="rotate(-16 157 97)">
							<rect x="83" y="34" width="123" height="111" rx="12" fill={ink} />
							<path d="M102 58h36m-36 14h56m-56 14h46" stroke="#c1edda" strokeWidth="5" />
						</g>
						<rect x="134" y="27" width="112" height="122" rx="12" fill={mint} />
						<g transform="rotate(9 210 95)">
							<rect x="157" y="30" width="116" height="124" rx="12" fill={card} stroke={rule} />
							<path d="M187 29h55v82l-28-15-27 15Z" fill={ink} />
							<path d="M214 41q4 21 21 23-18 3-21 23-4-20-21-23 18-4 21-23" fill="#fff" />
							<path d="M178 123h73m-73 13h46" stroke={line} strokeWidth="5" opacity=".42" />
						</g>
						<path d="M280 34q4 25 23 28-20 3-23 27-4-23-24-27 19-3 24-28" fill={amber} />
						<path d="m118 117 6 13 15 3-11 10 2 15-12-7-13 7 3-15-11-10 15-3Z" fill={amber} />
					</>
				)}
				{tool === "board" && (
					<>
						<g transform="rotate(-5 177 93)">
							<rect x="79" y="32" width="208" height="123" rx="15" fill={mint} />
							<rect x="72" y="24" width="208" height="123" rx="15" fill={ink} stroke="#328979" />
							<path d="M91 42h44m10 0h14" stroke="#d1f8e8" strokeWidth="5" />
							{[89, 148, 207].map((x, i) => (
								<g key={x}>
									<rect x={x} y="56" width="53" height="77" rx="6" fill="#083b36" opacity=".36" />
									<rect
										x={x + 4}
										y="61"
										width="45"
										height={i === 1 ? 46 : 30}
										rx="4"
										fill={i === 1 ? amber : i === 2 ? mint : card}
									/>
									<path
										d={`M${x + 12} 72h28m-28 9h18`}
										stroke={i === 0 ? line : "#17554b"}
										strokeWidth="3"
										opacity=".57"
									/>
								</g>
							))}
							<rect x="93" y="96" width="45" height="22" rx="4" fill={mint} />
						</g>
						<circle cx="265" cy="124" r="33" fill={card} stroke={rule} strokeWidth="3" />
						<path d="m249 124 11 11 22-25" stroke="#31a486" strokeWidth="8" />
					</>
				)}
				{tool === "feedback" && (
					<>
						<g transform="rotate(-6 173 100)">
							<path d="M85 75 159 19q15-11 29 0l74 56v71H85Z" fill="#dd8f2c" />
							<rect x="104" y="36" width="139" height="101" rx="9" fill={card} stroke={rule} />
							<path d="M126 56h50" stroke="var(--sheetaccent)" strokeWidth="7" />
							<path d="M126 72h94m-94 13h70" stroke={line} strokeWidth="5" opacity=".5" />
							<path d="M85 74 174 119 262 74v70q0 11-11 11H96q-11 0-11-11Z" fill={amber} />
							<path d="M87 151 163 104q10-7 21 0l76 47q-2 5-9 5H96q-7 0-9-5" fill="#ffda7c" />
						</g>
						<path d="m219 43 83-22-30 67-18-23Z" fill={ink} stroke="#239a82" strokeWidth="2" />
						<path d="m254 65 48-44-59 36-3 20Z" fill={mint} />
						<path d="M238 85q-31 47-67 12" stroke="#42957f" strokeWidth="2.5" strokeDasharray="3 6" />
					</>
				)}
				{tool === "archive" && (
					<g transform="rotate(-5 175 96)">
						<path d="M80 53q0-12 12-12h57l17 13h97q12 0 12 12v75H80Z" fill={ink} />
						<rect x="112" y="35" width="132" height="97" rx="8" fill={mint} transform="rotate(12 178 80)" />
						<rect x="98" y="54" width="151" height="84" rx="8" fill={card} />
						<path d="M78 86q-2-9 9-9h182q9 0 7 9l-11 58q-2 9-11 9H99q-9 0-11-9Z" fill={ink} stroke="#60b89b" />
						<path d="M150 106h52" stroke="#bdeedc" strokeWidth="8" />
						<path d="M228 77h20v47l-10-8-10 8Z" fill={amber} />
					</g>
				)}
			</g>
			<path d="M59 67q2 11 12 13-10 2-12 13-2-11-12-13 10-2 12-13" fill="var(--jade-swash)" />
			<path d="M310 99v12m-6-6h12" stroke="var(--sheetaccent)" strokeWidth="2" opacity=".45" />
		</svg>
	);
}

type JadeMastheadProps = {
	tool: Scene | undefined;
	title: ReactNode;
	description?: ReactNode;
	leadAction?: ReactNode;
	actions?: ReactNode;
	children?: ReactNode;
};

export function JadeMasthead({ tool, title, description, leadAction, actions, children }: JadeMastheadProps) {
	if (!tool)
		return (
			<PageHeader title={title} actions={actions} description={description}>
				{children}
			</PageHeader>
		);
	return (
		<>
			<header className="jade-mast" data-tool={tool}>
				<JadeTrails className="jade-mast-trails" />
				<div className="jade-mast-copy">
					<h1>
						{tool !== "archive" && <JadeToolArt name={tool} />}
						<span>{title}</span>
					</h1>
					{description && <p>{description}</p>}
					{leadAction}
				</div>
				<DeskScene tool={tool} />
			</header>
			{(actions || children) && (
				<div className="jade-controls">
					{actions && <div className="jade-controls-actions">{actions}</div>}
					{children}
				</div>
			)}
		</>
	);
}
