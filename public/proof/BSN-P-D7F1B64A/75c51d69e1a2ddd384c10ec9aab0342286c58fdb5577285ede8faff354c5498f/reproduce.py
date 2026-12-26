for label, tn, fn, reported in [("Exercise",99,16,46.919), ("Echo",186,34,82.199),
                                ("Combined",86,10,89.583)]:
    print(label,"reported NPV",reported,"%", "counted",tn,"of",tn+fn,100*tn/(tn+fn),"%")
