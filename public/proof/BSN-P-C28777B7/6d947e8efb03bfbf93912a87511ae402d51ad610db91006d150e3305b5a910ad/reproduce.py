tp, fp, fn, tn = 2, 14, 0, 156
print("Negative predictive value, printed 91.8%, calculated",100*tn/(tn+fn),"%")
print("Specificity, printed 91.8%, calculated",100*tn/(tn+fp),"%")
print("Accuracy, printed 96.2%, calculated",100*(tp+tn)/(tp+fp+fn+tn),"%")
