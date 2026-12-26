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
check('Cardiovascular events', 8, 40, 15, 40, '0.02')
check('Heart failure', 0, 40, 1, 40, '<0.05')
check('Arrhythmia in hospital', 7, 40, 14, 40, '<0.05')
check('Acute coronary events', 4, 40, 8, 40, '<0.05')
check('Troponin I elevation', 1, 40, 4, 40, '<0.01')
check('Ischaemia', 6, 40, 13, 40, '<0.01')
