for label, cases, sp, ppv, acc in [("Death",4,72.9,73.3,86), ("High score",7,77.4,75,88)]:
    controls = 100 - cases
    tables = [(tp,tn) for tp in range(cases+1) for tn in range(controls+1)
              if 100*tp/cases >= 99.5 and abs(100*tn/controls-sp) <= 0.05]
    (tp,tn), = tables
    fp = controls - tn
    print(label, "reported PPV and accuracy", ppv, acc)
    print("TP FP FN TN",tp,fp,cases-tp,tn)
    print("PPV %.3f%%, accuracy %d%%" % (100*tp/(tp+fp),tp+tn))
