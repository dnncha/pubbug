for group,sp,precision,printed in [("STEMI",100,.5,78.5),("NSTEMI",98.84,.005,90.8)]:
    low = min(100-.5,sp-precision)
    print(group,"reported accuracy",printed,"% lower bound",low,"%")
    assert printed+.05 < low
print('Unstable angina, reported accuracy 87.5%, upper bound',max(86.24,76.98)+.005,'%')
