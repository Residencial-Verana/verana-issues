import { Block, Line, Skeleton } from "@/components/skeleton";
import { RosterIntro } from "../intros";

export default function Loading() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <RosterIntro />
        <Skeleton>
          <Line w="100%" className="mt-3 w-52" />
        </Skeleton>
      </div>
      <Skeleton className="flex flex-col rounded-md border border-line bg-surface">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 border-b border-line px-4 py-3 last:border-0">
            <Block className="h-7 w-24 rounded-sm" />
            <Line w="100%" className="w-40 text-[15px] leading-5 max-sm:hidden" />
            <Block className="ml-auto h-11 w-36 rounded-sm" />
            <Block className="h-11 w-28 rounded-md" />
          </div>
        ))}
      </Skeleton>
    </div>
  );
}
