for label,se,sp,d,printed in [("3 or more",82.3,77.8,.05,61.5),("Under 3",97.3,80,.5,95.8)]:
    low, high = min(se-.05,sp-d), max(se+.05,sp+d)
    print(label, "reported accuracy", printed, "% bounds", low, high)
    print("Overlapping ranges", low <= printed+.05 and high >= printed-.05)
