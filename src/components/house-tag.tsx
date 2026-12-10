export function HouseTag({ code }: { code: string }) {
  return (
    <span className="rounded-sm bg-sunken px-2.5 py-1 font-mono whitespace-nowrap text-[15px] leading-5 font-bold">
      Casa {code}
    </span>
  );
}
