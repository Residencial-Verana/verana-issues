import { Block, Line } from "@/components/skeleton";

// Shapes shared by several loading screens. Sizes copy the real markup so nothing moves when data arrives.

export function ChipSkeleton({ w = "w-28" }: { w?: string }) {
  return <Block className={`h-7 rounded-sm ${w}`} />;
}

/** A ranking item, a junta issue card or a closed poll: title, a line of text, chips. */
export function CardSkeleton({ number = false }: { number?: boolean }) {
  return (
    <div className="flex gap-3 rounded-md border border-line bg-surface p-4">
      {number ? <Line w="60%" className="w-6 flex-none text-[22px] leading-7" /> : null}
      <div className="flex min-w-0 flex-auto flex-col gap-2">
        <Line w="70%" className="text-[20px] leading-[26px]" />
        <Line w="90%" className="max-sm:hidden" />
        <div className="flex gap-3">
          <ChipSkeleton />
          <Line w="100%" className="w-36 text-[14px] leading-5" />
        </div>
      </div>
    </div>
  );
}

/** A live poll card on the home page and in Votaciones. */
export function PollCardSkeleton() {
  return (
    <div className="flex flex-col gap-4 rounded-md border border-line bg-surface p-5">
      <div className="flex items-center gap-3">
        <ChipSkeleton />
        <Line w="100%" className="w-56 text-[14px] leading-5" />
      </div>
      <Line w="60%" className="text-[20px] leading-[26px]" />
      <Line w="85%" />
      <Block className="h-3 rounded-full" />
      <Block className="h-12 w-40 rounded-md" />
    </div>
  );
}

/** A side box with a heading, a few lines and a button. */
export function BoxSkeleton({ lines = 3, button = false }: { lines?: number; button?: boolean }) {
  return (
    <div className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5">
      <Line w="55%" className="text-[20px] leading-[26px]" />
      {Array.from({ length: lines }, (_, i) => (
        <Line key={i} w={i === lines - 1 ? "65%" : "100%"} />
      ))}
      {button ? <Block className="h-12 w-44 rounded-md" /> : null}
    </div>
  );
}

/** A closed poll line: title, turnout and close date, the results link. */
export function ClosedPollSkeleton() {
  return (
    <div className="flex flex-col gap-1 border-b border-line pb-4">
      <Line w="55%" />
      <Line w="70%" className="text-[14px] leading-5" />
      <Line w="100%" className="w-56 text-[15px] leading-[44px]" />
    </div>
  );
}
