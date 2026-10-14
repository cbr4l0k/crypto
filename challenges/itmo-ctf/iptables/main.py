from netaddr import IPSet

if __name__ == "__main__":
    
    lines = []

    main_range = IPSet(["112.0.0.0/4"])

    with open("ranges.txt", "r") as file:
        for l in file:
            lines.append(l.strip())
    ipset = IPSet(lines)

    difference = main_range - ipset

    print("flag ->", end=" ")
    for ip in difference:
        print(ip)



