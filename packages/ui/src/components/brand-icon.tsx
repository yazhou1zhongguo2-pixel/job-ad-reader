type Props = Omit<React.ComponentProps<"svg">, "children"> & {
	alt?: string;
};

/** Single source for the workbench mark, including the initial loader and install icons. */
export function BrandIcon({ alt = "求职工作台", ...props }: Props) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 42 42"
			width="42"
			height="42"
			role={alt ? "img" : undefined}
			aria-label={alt || undefined}
			aria-hidden={alt ? undefined : true}
			focusable="false"
			{...props}
		>
			<path d="M3 6q0-3 3.5-3H25l10 10v20q0 5-5 5H8q-5 0-5-5Z" fill="#126452" />
			<path d="M24 3v8q0 3 3 3h8Z" fill="#abddc9" />
			<path d="M11 13h7m-7 6h13m-13 6h9" stroke="#fff" strokeWidth="2.9" strokeLinecap="round" />
			<path d="M21 31q4-1 6-4l9-11q2-2 4 0t0 4L29 32q-4 3-8 3Z" fill="#ffbf46" />
			<path d="m35 17 4 4" stroke="#fff1b9" strokeWidth="2.3" />
		</svg>
	);
}
