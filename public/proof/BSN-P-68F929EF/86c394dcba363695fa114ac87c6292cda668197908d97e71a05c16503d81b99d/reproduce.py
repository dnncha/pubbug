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
check('All participants', 11, 123, 7, 125, '0.04')
check('Deaths only', 11, 13, 7, 15, '0.04')
