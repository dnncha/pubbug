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
check('Delirium', 9, 44, 4, 44, '0.040')
from math import exp, log
ratio = 4*35/(40*9)
se = (1/4 + 1/35 + 1/40 + 1/9)**0.5
print("Odds ratio and 95% interval", ratio, exp(log(ratio)-1.96*se), exp(log(ratio)+1.96*se))
