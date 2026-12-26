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
check('Major events, one per patient assumed', 20, 186, 10, 188, '0.007')
check('Stent thrombosis', 3, 186, 1, 188, '0.032')
check('Breathlessness', 24, 186, 34, 188, '0.019')
print('Figure 2, reported 0.028, one degree of freedom', erfc(sqrt(5.613/2)))
