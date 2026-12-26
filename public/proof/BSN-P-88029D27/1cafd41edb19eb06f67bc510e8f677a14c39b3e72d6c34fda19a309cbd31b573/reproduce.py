for time,se,sp,ppv,npv in [("Maximum",.92,.67,.75,.99),("12 hours",.77,.75,.77,.75)]:
    tp, = [x for x in range(27) if abs(x/26-se)<=.005]
    tn, = [x for x in range(25) if abs(x/24-sp)<=.005]
    print(time, "reported PPV and NPV", ppv, npv)
    print("TP, TN, FP, FN", tp,tn,24-tn,26-tp)
    print("Calculated PPV and NPV",tp/(tp+24-tn),tn/(tn+26-tp))
