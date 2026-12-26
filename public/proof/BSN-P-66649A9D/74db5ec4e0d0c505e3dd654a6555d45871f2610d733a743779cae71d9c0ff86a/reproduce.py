for label, groups, counts in [("NLR",[94,93,94],[79,80,81]),
                              ("PLR",[94,94,93],[87,74,79]),
                              ("MLR",[94,94,93],[17,10,14])]:
    rest = [n-x for n,x in zip(groups,counts)]
    print(label,"participants",sum(groups),"listed as male",sum(counts),"others",rest,sum(rest))
