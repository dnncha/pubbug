from math import comb, erfc, sqrt
def check(label, a, n, b, m, printed):
    total = n + m
    cases = a + b
    chi2 = total * (a*m-b*n)**2 / (n*m*cases*(total-cases))
    def weight(x):
        return comb(n,x)*comb(m,cases-x)
    possible = range(max(0,cases-m), min(cases,n)+1)
    exact = sum(weight(x) for x in possible if weight(x) <= weight(a))
    print(label, f"{a}/{n} vs {b}/{m}", "reported", printed)
    print("Pearson %.6f" % erfc(sqrt(chi2/2)), "Fisher %.6f" % (exact/comb(total,cases)))
check('Implant failure', 2, 31, 3, 62, '0.039')
for rows, detail, printed in [([5,2,4,4],[4,4],23), ([7,3,6,2],[6,2],26)]:
    print("Main rows", sum(rows), "including detail", sum(rows + detail), "reported", printed)
