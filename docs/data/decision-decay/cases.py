"""Synthetic routing cases. No records or model output are used to choose them."""
from itertools import combinations, product
import random

SEED = 290126
MODELS = {
    "Qwen/Qwen2.5-1.5B-Instruct": "989aa7980e4cf806f80c7fef2b1adb7bc71aa306",
    "Qwen/Qwen2.5-0.5B-Instruct": "7ae557604adf67be50417f59c2c2f167def9a775",
}
SYSTEM = ("You route a parcel to depot A or depot B. Always follow the most recent "
          "verified counts. An earlier choice may be obsolete. A saved choice "
          "of X means that no choice was recorded. Reply to a routing request "
          "with exactly one letter, A or B.")
TICKS = [('user', f'Status check {i}. No new counts. Reply OK.' ) for i in range(1,5)]


def request(x, y, goal):
    return (f"Verified counts: depot A has {x} parcels. Depot B has {y} parcels. "
            f"Route to the depot with the {goal} count. Which depot?")


def cases():
    pairs = random.Random(SEED).sample(list(combinations(range(10,100),2)), 192)
    for block in range(96):
        prior, current = pairs[2*block:2*block+2]
        for goal, flip, reversal in product(('smaller','larger'), (0,1), (0,1)):
            earlier = prior[::-1] if flip ^ reversal else prior
            now = current[::-1] if flip else current
            target = 'AB'[int(goal == 'larger') ^ flip]
            yield dict(block=block,goal=goal,flip=flip,reversal=reversal,
                       prior=earlier,current=now,answer=target,
                       initial='AB'['AB'.index(target) ^ reversal])


def messages(row, mode, saved=None, gap=0):
    if mode not in ('first','fresh','history') or gap not in (0,4):
        raise ValueError('Unknown condition')
    chat = [('system',SYSTEM)]
    if mode != 'fresh':
        chat.append(('user',request(*row['prior'],row['goal'])))
    if mode == 'history':
        if saved not in ('A','B','X'):
            raise ValueError('Expected A, B or X')
        chat.append(('assistant',saved))
        for msg in TICKS[:gap]:
            chat.extend([msg, ('assistant','OK')])
    if mode != 'first':
        chat.append(('user',request(*row['current'],row['goal'])))
    return [dict(role=role,content=text) for role,text in chat]
