"""Acceptance checks for campaign PNG palettes and bottom-up puzzle topology."""
from collections import deque
from itertools import combinations
from math import dist

# Delta E in OKLab units (L in [0, 1]). Use the same limit on every island.
MIN_COLOR_DISTANCE = 0.095


def oklab(rgb):
    def linear(channel):
        value = channel / 255
        return value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4

    r, g, b = map(linear, rgb)
    l = (.4122214708*r + .5363325363*g + .0514459929*b) ** (1/3)
    m = (.2119034982*r + .6806995451*g + .1073969566*b) ** (1/3)
    s = (.0883024619*r + .2817188376*g + .6299787005*b) ** (1/3)
    return (.2104542553*l + .793617785*m - .0040720468*s,
            1.9779984951*l - 2.428592205*m + .4505937099*s,
            .0259040371*l + .7827717662*m - .808675766*s)


def minimum_gap(colors):
    return min(dist(a, b) for a, b in combinations(map(oklab, colors), 2))


def limits(difficulty, height):
    # The shortest route to the top and the opening reach progress independently.
    top = 1 + (difficulty + 3) // 8
    one = max(3, round(height * (.79 - difficulty * .0069)))
    two = min(height, one + max(3, round(height * (.35 - difficulty * .0025))))
    return top, one, two


def neighbors(index, width, height):
    if index >= width:
        yield index - width
    if index + width < width * height:
        yield index + width
    if index % width:
        yield index - 1
    if index % width + 1 < width:
        yield index + 1


def route_metrics(cells, width, height):
    """Count successive color regions along the cheapest route from any entrance."""
    count = [len(cells) + 1] * len(cells)
    pending = deque(range(len(cells) - width, len(cells)))
    for index in pending:
        count[index] = 1
    while pending:
        current = pending.popleft()
        for other in neighbors(current, width, height):
            crossing = cells[current] != cells[other]
            cost = count[current] + crossing
            if cost < count[other]:
                count[other] = cost
                if crossing:
                    pending.append(other)
                else:
                    pending.appendleft(other)
    def depth(budget):
        return height - next(i // width for i, value in enumerate(count) if value <= budget)
    return min(count[:width]), depth(1), depth(2)


def check_artwork(stage, difficulty):
    colors = [bytes.fromhex(item[1:]) for item in stage["colors"]]
    gap = minimum_gap(colors)
    route = route_metrics(stage["cells"], stage["w"], stage["h"])
    top, one, two = limits(difficulty, stage["h"])
    if gap < MIN_COLOR_DISTANCE or route[0] < top or route[1] > one or route[2] > two:
        raise ValueError(f"{stage['code']}: palette gap {gap:.4f}, route {route}; "
                         f"require gap >= {MIN_COLOR_DISTANCE}, top >= {top}, "
                         f"one color <= {one} rows, two regions <= {two} rows")
