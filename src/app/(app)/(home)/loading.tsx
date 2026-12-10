import { Skeleton } from "@/components/skeleton";
import { HomeHowTo, HomeRankingIntro } from "../intros";
import { BoxSkeleton, CardSkeleton } from "../skeletons";

/** Home: the ranking's title and the side boxes are fixed text; the ranking and polls load. */
export default function Loading() {
  return (
    <div className="flex flex-wrap items-start gap-10">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <h1 className="sr-only">Inicio</h1>
        <section className="flex flex-col gap-3">
          <HomeRankingIntro />
          <Skeleton className="flex flex-col gap-3">
            <CardSkeleton number />
            <CardSkeleton number />
            <CardSkeleton number />
          </Skeleton>
        </section>
      </div>
      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
        <HomeHowTo />
        <Skeleton>
          <div className="border-t border-line pt-5">
            <BoxSkeleton lines={2} />
          </div>
        </Skeleton>
      </aside>
    </div>
  );
}
