import requests
import re
import numpy as np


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
        'https://lms.itmo.xyz/courses/94/modules/384/tasks/1920/submit/',
        cookies=cookies,
        headers=headers,
        json=json_data,
    )

    return response

regex = r"^((-)?(\d+))x\^2(\+)?((-)?\d+)x(\+)?((-)?\d+)=0"
lines = []

with open("mod.txt", "r", encoding="utf-8") as file:
    for l in file:
        lines.append(l.strip())

answer = []

for line in lines:
    findings = re.search(regex, line)
    a = int(findings.group(1))
    b = int(findings.group(5))
    c = int(findings.group(8))

    roots = np.roots([a, b, c]).tolist()

    # Only append the positive root
    if len(roots) > 0:
    	answer.append(chr(int(max(roots))))
    else:
    	answer.append("🐍")




print("".join(answer))





# real_flag = re.search(r"flag\{.*\}", full_flag).group(0)
# print( real_flag )
# send_answer(real_flag)





