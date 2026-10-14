import requests
import re

ex = lambda m,b,y: (y - b) / m

def send_answer(answer: str): 
    cookies = {
        'csrftoken': 'V3kdaES37ZY9ZfYTWgBtNKjPHv3VokQm',
        'sessionid': 'nvzb2breibutqd5o1otwy4imfnzhzdzs',
    }

    headers = {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:142.0) Gecko/20100101 Firefox/142.0',
        'Accept': '*/*',
        'Accept-Language': 'en-US,en;q=0.5',
        'Referer': 'https://lms.itmo.xyz/courses/94/modules/384/tasks/1919',
        'Content-Type': 'application/json',
        'X-CSRFToken': 'u7hgq6RMw20kwtf09jSIZfyZX2ZeD0O3f0rjqAzFtROjly3JVpj1CPHEunSZRauf',
        'Origin': 'https://lms.itmo.xyz',
        'Sec-GPC': '1',
        'Connection': 'keep-alive',
        'Sec-Fetch-Dest': 'empty',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Site': 'same-origin',
        'Priority': 'u=4',
        'Pragma': 'no-cache',
        'Cache-Control': 'no-cache',
    }

    json_data = {
        'answer': answer,
    }

    response = requests.post(
        'https://lms.itmo.xyz/api/modules/384/tasks/1919/submit/',
        cookies=cookies,
        headers=headers,
        json=json_data,
    )

    return response

regex = r"(-)?(\d+)x\s(-)?(\+)?\s(\d+)\s=\s(\d+)$"
lines = []

with open("math_1.txt", "r", encoding="utf-8") as file:
    for l in file:
        lines.append(l.strip())

answer = []

for line in lines:
    findings = re.search(regex, line)
    y = int(findings.group(6))
    m = int(f"{'-' if findings.group(1) else ''}{findings.group(2)}")
    b = int(f"{'-' if findings.group(3) else ''}{findings.group(5)}")

    if m == 0:
        answer.append("🐍")
    else:
        x = ex(m,b,y)
        if x.is_integer():
            answer.append(chr(int(x)))
        else:
            answer.append("NOANSWER")

full_flag = "".join(answer)

real_flag = re.search(r"flag\{.*\}", full_flag).group(0)
print( real_flag )

send_answer(real_flag)





