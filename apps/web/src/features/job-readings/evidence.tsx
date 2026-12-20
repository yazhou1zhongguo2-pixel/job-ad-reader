/** Only navigate to literal, unambiguous evidence in this posting. Keep the original text intact. */
export function uniqueQuoteOffset(posting: string, quote: string): number {
	if (!quote.trim()) return -1;
	const start = posting.indexOf(quote);
	return start !== -1 && posting.indexOf(quote, start + 1) === -1 ? start : -1;
}

type EvidenceTextProps = { posting: string; quote: string };

export function EvidenceText({ posting, quote }: EvidenceTextProps) {
	const start = uniqueQuoteOffset(posting, quote);
	if (start === -1) return <>{posting}</>;
	return (
		<>
			{posting.slice(0, start)}
			<mark className="jade-mark">{quote}</mark>
			{posting.slice(start + quote.length)}
		</>
	);
}
