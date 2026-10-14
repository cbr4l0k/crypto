from collections import defaultdict

def repetition_dict(n,m):
    """Distribution dict  last digit of n^i, from i=1 to m."""
    dist = defaultdict(lambda : [])
    for i in range(1, m+1):
        last_digit = pow(n, i, 10)
        dist[last_digit].append(i)

    return dict(dist)

ej = repetition_dict(3, 2023)
print(ej)

print(set(ej.keys()))
