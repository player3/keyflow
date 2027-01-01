"""Rebuild the offline frequency table from NLTK Gutenberg (Python 3)."""
from collections import Counter
from pathlib import Path
import hashlib, re, sys

source = Path(sys.argv[1]).read_bytes()
if hashlib.sha256(source).hexdigest() != '5ce9042c0d8536b072b61d4c7c4e6d70c72d9dbb5f3d816261326d9280749266':
    raise ValueError('Expected NLTK gutenberg/carroll-alice.txt')
tokens = re.findall('[a-z]+',source.decode('ascii').lower())
counts = Counter(w for w in tokens if 2 <= len(w) <= 9 or w in ('a','i'))
words = dict(counts.most_common(420))
for letter in 'abcdefghijklmnopqrstuvwxyz':
    for w,n in [(w,n) for w,n in counts.most_common() if letter in w][:6]:
        words[w] = n
print(' '.join(w+str(n) for w,n in words.items()))
