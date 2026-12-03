#!/usr/bin/env python3
"""Estimate bingo counts for the event specification."""

from __future__ import annotations

import argparse
import random
import statistics

LINES = (
    tuple(tuple(row * 5 + column for column in range(5)) for row in range(5))
    + tuple(tuple(row * 5 + column for row in range(5)) for column in range(5))
    + ((0, 6, 12, 18, 24), (4, 8, 12, 16, 20))
)


def simulate_event(topic_count: int, draw_count: int, player_count: int) -> tuple[int, int]:
    topics = list(range(topic_count))
    drawn = set(random.sample(topics, draw_count))
    bingo_counts: list[int] = []

    for _ in range(player_count):
        selected = random.sample(topics, 24)
        random.shuffle(selected)
        card: list[int | None] = selected[:12] + [None] + selected[12:]
        marked = {index for index, topic in enumerate(card) if topic is None or topic in drawn}
        bingo_counts.append(
            sum(all(index in marked for index in line) for line in LINES)
        )

    return (
        sum(count >= 1 for count in bingo_counts),
        sum(count >= 2 for count in bingo_counts),
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--trials", type=int, default=10_000)
    parser.add_argument("--seed", type=int, default=20_260_301)
    parser.add_argument("--players", type=int, default=100)
    parser.add_argument("--draws", type=int, default=15)
    parser.add_argument("--min-topics", type=int, default=28)
    parser.add_argument("--max-topics", type=int, default=40)
    args = parser.parse_args()

    if args.min_topics < 24:
        parser.error("--min-topics must be at least 24")
    if not 0 < args.draws <= args.min_topics:
        parser.error("--draws must be between 1 and --min-topics")
    if args.trials < 1 or args.players < 1:
        parser.error("--trials and --players must be positive")

    random.seed(args.seed)
    print("topics,bingo,double_or_more")
    for topic_count in range(args.min_topics, args.max_topics + 1):
        results = [
            simulate_event(topic_count, args.draws, args.players)
            for _ in range(args.trials)
        ]
        bingo_mean = statistics.mean(bingo for bingo, _ in results)
        double_mean = statistics.mean(double for _, double in results)
        print(f"{topic_count},{bingo_mean:.2f},{double_mean:.2f}")


if __name__ == "__main__":
    main()
