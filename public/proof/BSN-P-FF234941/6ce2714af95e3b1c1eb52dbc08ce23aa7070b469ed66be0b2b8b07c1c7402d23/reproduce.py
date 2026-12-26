low = min(.8-.05,.98-.005)
print("Reported accuracy 0.58. Lower bound",low)
assert .58+.005 < low
tp,fn,fp,tn = 18,205,7,276
rates = [tp/(tp+fn),tn/(tn+fp),tp/(tp+fp),tn/(tn+fn),(tp+tn)/(tp+tn+fp+fn)]
print("Illustration only, sensitivity, specificity, PPV, NPV, accuracy")
print([round(x,2) for x in rates])
