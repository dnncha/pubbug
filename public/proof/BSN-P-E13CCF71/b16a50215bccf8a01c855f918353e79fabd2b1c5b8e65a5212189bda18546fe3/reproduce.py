se, sp, ppv, npv = 30.0, 94.0, 53.6, 50.9
def odds(p):
    return p/(100-p)
def implied(a,b,c):
    ratio = odds(a)*odds(b)/odds(c)
    return 100*ratio/(1+ratio)
d = 0.05
low = implied(se-d, sp-d, ppv+d)
high = implied(se+d, sp+d, ppv-d)
print("Reported NPV", npv, "%")
print("Implied NPV range %.6f to %.6f percent" % (low, high))
print("Diagnostic odds ratio from sensitivity and specificity", odds(se)*odds(sp))
print("Diagnostic odds ratio from predictive values", odds(ppv)*odds(npv))
assert high < npv-d or low > npv+d
print("NPV for equally sized groups",94/(94+70))
print("Reported comparison of odds ratios",41.3/1.2)
