"""Regenerate the compact fixed sky from the ESA Hipparcos Main Catalogue (I/239)."""
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
import math
import struct

query = urlencode({
    '-source': 'I/239/hip_main', '-out': 'HIP,RAICRS,DEICRS,Vmag,B-V,pmRA,pmDE',
    'Vmag': '<5.6', '-out.max': '6000',
})
endpoint = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?'
destination = Path(__file__).resolve().parents[1] / 'assets/hipparcos-v56.bin'


def encode(lines):
    result = bytearray()
    ids = set()
    years_to_j2000 = 8.75
    degrees_per_mas = 1 / 3600000
    for line in lines:
        row = line.split('\t')
        if len(row) != 7 or not row[0].strip().isdigit() or not (row[1].strip() and row[2].strip()):
            continue
        hip = int(row[0])
        ra, dec, magnitude = map(float,row[1:4])
        bv = float(row[4]) if row[4].strip() else .55
        # pmRA in Hipparcos is mu_alpha*cos(delta); both motion columns are mas/year.
        ra += float(row[5].strip() or 0) * years_to_j2000 * degrees_per_mas / math.cos(math.radians(dec))
        dec += float(row[6].strip() or 0) * years_to_j2000 * degrees_per_mas
        if hip in ids or magnitude >= 5.6:
            raise ValueError('Unexpected duplicate or magnitude in catalogue')
        ids.add(hip)
        result.extend(struct.pack('<Hhbb', round(ra % 360 / 360 * 65535), round(dec / 90 * 32767),
                                  round(magnitude * 20), max(-128,min(127,round(bv * 50)))))
    if len(ids) != 3189 or 32349 not in ids:
        raise ValueError('Incomplete catalogue response')
    return result


if __name__ == '__main__':
    with urlopen(endpoint + query,timeout=45) as response:
        data = encode(response.read().decode().splitlines())
    destination.write_bytes(data)
    print(f'Wrote {len(data)//6} stars to {destination.name}')
