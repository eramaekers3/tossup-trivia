"""Everything the car mode voice says, and how to say the awkward bits."""
import json, os, re
HERE = os.path.dirname(os.path.abspath(__file__))
BANK = json.load(open(os.path.join(HERE, '../src/questions.json')))
CATS = ['Literature', 'History', 'Science and math', 'Fine arts', 'Geography', 'Religion and myth', 'Philosophy and social science', 'Pop culture and sports']

# ---------- pronunciation ----------
ORD = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth', 'Thirteenth', 'Fourteenth', 'Fifteenth', 'Sixteenth', 'Seventeenth', 'Eighteenth', 'Nineteenth', 'Twentieth', 'Twenty-first', 'Twenty-second', 'Twenty-third']
CARD = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty']
def roman(s):
    v = {'I': 1, 'V': 5, 'X': 10}; return sum(-v[a] if v[a] < v.get(b, 0) else v[a] for a, b in zip(s, s[1:] + ' '))
RULERS = 'Elizabeth|Nicholas|Francis|Charles|James|Napoleon|Philip|Henry|Catherine|Peter|Cyrus|Darius|Alexander|Leopold|Wilhelm|William|Otto|Justinian|George|Edward|Mary|Ptolemy|Ramses|Pedro|Frederick|Constantine|Louis|Richard|Xerxes|Haile Selassie|Franz Joseph|Urban|Clement|Pius|Leo|Gregory|Julius|Sixtus'
SAY = {'the letter A.': 'the letter [A](/ˈA/).', 'letter A': 'letter [A](/ˈA/)', 'e-pay': 'e pay', '5050': 'five thousand fifty', '5,050': 'five thousand fifty', '007': 'double O seven', 'New Jersey v. T.L.O.': 'New Jersey versus T L O', 'amicus curiae': '[amicus](/əmˈikəs/) [curiae](/kjˈʊɹiˌI/)', 'AC/DC': '[A](/ˈA/) C D C', 'clay, not lead': 'clay, not [lead](/lˈɛd/)', 'works combines': 'works [combines](/kˈɑmbInz/)', 'coquí': '[coquí](/kOkˈi/)', 'saguaro': '[saguaro](/səwˈɑɹO/)', 'pluribus unum': 'pluribus [unum](/ˈunəm/)', 'Monsters, Inc..': 'Monsters Ink.', 'A, A, B, B, A': '[A](/ˈA/), [A](/ˈA/), B, B, [A](/ˈA/)', 'Monsters, Inc': 'Monsters Ink', 'Wind-Up': '[Wind](/wˈInd/) Up', 'VSEPR': '[VSEPR](/vˈɛspəɹ/)', 'SAMO': '[SAMO](/sˈAmO/)', 'NP-complete': 'N P complete', '[4+2]': 'four plus two', '1.00': 'one point zero zero', 'Melencolia I ': 'Melencolia One ', 'Either/Or': 'Either Or', 'IKEA': '[IKEA](/ˌIkˈiə/)', '490 BC': 'four ninety BC', '480 BC': 'four eighty BC'}
# Names the voice model gets wrong, by sound. Whole words only.
PHON = dict(x.split('=') for x in """Geiger=ɡˈIɡəɹ Daguerre=dəɡˈɛɹ Gaudí=ɡWdˈi kintsugi=kɪntsˈuɡi Passepartout=pˌæspɑɹtˈu quinceañera=kˌinsAənjˈɛɹə aqueducts=ˈækwədˌʌkts Pamukkale=pəmˈukəlˌA bowing=bˈWɪŋ déjà=dˌAʒˈɑ Mauna=mˈWnə kappa=kˈɑpə Chopin=ʃˈOpæn Karel=kˈɑɹəl Kesey=kˈizi Laika=lˈIkə Cunha=kˈunjə machina=mˈɑkɪnə Röntgen=ɹˈɛntɡən Munch=mˈʊŋk sorites=səɹˈItiz Maillard=mIˈɑɹ Zaire=zIˈɪɹ Meegeren=mˈAɡəɹən Khalifa=kəlˈifə Mobutu=məbˈutu Félicette=fˌAlisˈɛt Compson=kˈɑmpsən
al-Khwarizmi=ælkwɑɹˈɪzmi Abebe=əbˈAbA Amartya=əmˈɑɹtjə Anatevka=ˌænətˈɛvkə Atreides=ətɹˈAdiz Adwa=ˈædwə Bifröst=bˈɪfɹɑst Binet=bɪnˈA Boccaccio=bOkˈɑʧiO Breitenfeld=bɹˈItənfˌɛlt
Canio=kˈɑnjO Cesario=sɛzˈɑɹiO Château=ʃætˈO Dantès=dɑntˈɛs Dirac=dɪɹˈæk Elie=ˈɛli Wiesel=vizˈɛl Frege=fɹˈAɡə Gehrig=ɡˈɛɹɪɡ Gombe=ɡˈɑmbA Grizabella=ɡɹˌɪzəbˈɛlə Gustavus=ɡʌstˈAvəs Gymnopédies=ʒˌimnOpˈAdi
Habermas=hˈɑbəɹmɑs Haruki=hɑɹˈuki Huygens=hˈIɡənz Itasca=Itˈæskə Ixion=ɪksˈIən Juárez=hwˈɑɹɛz Jürgen=jˈɜɹɡən Kahanamoku=kəhˌɑnəmˈOku Kaieteur=kˌItˈʊɹ Kamchatka=kæmʧˈætkə Kowalski=kəwˈɔlski
Lorelei=lˈɔɹəlˌI Lech=lˈɛk Mahfouz=mɑfˈuz Mahishasura=məhˌiʃəsˈʊɹə Mahomes=məhˈOmz Maurier=mˈɔɹiˌA Meleager=mˌɛliˈAɡəɹ Michaelis=mɪkˈAlɪs Monod=mɔnˈO Morgause=mɔɹɡˈɔz Mswati=əmswˈɑti Murakami=mˌʊɹəkˈɑmi
Naguib=nəɡˈib Ndembu=əndˈɛmbu Okhotsk=Okˈɑtsk Ozu=ˈOzu Pagliacci=pˌɑliˈɑʧi Pétain=pAtˈæn Polynices=pˌɑlɪnˈIsiz Porfiry=pˈɔɹfəɹi Rakhsh=ɹˈækʃ Rapunzel=ɹəpˈʌnzᵊl Reis=ɹˈAs Rublev=ɹublˈAv Rowley=ɹˈWli Salome=səlˈOmi Satie=sɑtˈi
Scuola=skwˈOlə Tevye=tˈɛvjə Timur=tɪmˈʊɹ Titano=titˈɑnO Uros=ˈuɹOs Veronese=vˌɛɹOnˈAzi Verdun=vɜɹdˈʌn giubba=ʤˈubə Wałęsa=vɑwˈɛnsə Yasujirō=jˌɑsuʤˈiɹO Yunque=jˈuŋkA Zetian=zətjˈɛn Zosima=zOsˈimə Zátopek=zˈɑtOpˌɛk""".split())
def spoken(t):
    for a, b in SAY.items(): t = t.replace(a, b)
    t = re.sub(r'(?<![\w\[])(' + '|'.join(PHON) + r")(?![\w\]])", lambda m: f'[{m[1]}](/{PHON[m[1]]}/)', t)
    t = re.sub(r'\b(War|Part|Act|Apollo|Type|Volume|Chapter|Mark|Final Fantasy|Rocky|Saturn) ([IVX]+)\b', lambda m: f'{m[1]} {CARD[roman(m[2])]}', t)
    t = re.sub(r'\b(' + RULERS + r') ([IVX]+)\b', lambda m: f'{m[1]} the {ORD[roman(m[2])]}', t)
    t = re.sub(r'\b([A-Z][a-zé]+) (I[IVX]+|V[I]+|X[IVX]+)\b', lambda m: f'{m[1]} the {ORD[roman(m[2])]}', t)
    return re.sub(r'\bSt\. ', 'Saint ', t).replace('U.S.', 'U S').replace('U.K.', 'U K')

def clues(q):
    a, b = q['q'].split(' * '); m, l = b.split(' For 10 points, '); return [a, m, l[0].upper() + l[1:]]
def question(q):
    a = q['a'].replace('_', ''); return clues(q) + [a + '.']

# ---------- everything between the questions ----------
CORE = ['Welcome to Tossup! Say your answer after each clue. If you need me, just say repeat, skip, or pause. Here we go!',
        'Welcome to Tossup! Call out your answers after each clue. Here we go!',
        'Fifteen points on the line. Ready?', 'Next question.', 'And that’s the game!', 'It’s tied at the top.', 'You are racking up the points!',
        'Wow, first clue!', 'Yes! So fast!', 'Nailed it!', 'Correct!', 'Yes!', 'That’s it!', 'You got it!', 'The answer is…', 'Oh, tough one.', 'So close.', 'Not this time.']
CORE += ['~yes', '~no', '~go', '~150', '~300', '~900'] + [c + '.' for c in CATS] + [f'{n} points.' for n in (5, 10, 15, 20, 25, 30, 45)]
ROUNDS = [r if re.search(r'\W$', r) else r + '.' for r in dict.fromkeys(q['r'] for q in BANK if q.get('r'))]   # named rounds, like "Border hop"
CORE += ROUNDS
CORE += [f'{w} {n}.' for n in range(1, 61) for w in ('Question', 'Number')]
CORE += [x for n in range(1, 9) for x in (f'Player {n}, you’re up.', f'Player {n} is in the lead.')]
SCORES = [f'You have {n} points.' for n in range(0, 605, 5)] + [f'With {n} points.' for n in range(0, 605, 5)]
NAMES = '''Aaron Abby Abigail Adam Addison Aiden Alan Alex Alexa Alexander Alexis Alice Alicia Allison Alyssa Amanda Amber Amelia Amy Ana Andrea Andrew Andy Angela Angelina Anna Anne Annie Anthony April Aria Ariana Ashley Ashton Audrey Austin Autumn Ava Avery Barbara Beau Becca Becky Bella Ben Benjamin Beth Bill Billy Blake Bob Bobby Brad Brady Brandon Brayden Brenda Brett Brian Brianna Brittany Brody Brooke Brooklyn Bryan Bryce Caleb Callie Cameron Carl Carla Carlos Carly Carol Caroline Carson Carter Casey Cassie Catherine Chad Charles Charlie Charlotte Chase Chelsea Chloe Chris Christian Christina Christine Christopher Claire Clara Clayton Cody Cole Colin Connor Cooper Courtney Craig Crystal Dad Daisy Dale Dan Dana Daniel Danielle Danny Dave David Dawson Dean Deb Debbie Deborah Dennis Derek Devin Diana Diane Diego Dominic Don Donna Doug Drew Dylan Easton Ed Eddie Edward Elena Eli Eliana Elijah Elizabeth Ella Ellen Ellie Emily Emma Eric Erica Erin Ethan Eva Evan Evelyn Faith Finn Frank Gabby Gabe Gabriel Gabriella Gage Garrett Gary Gavin George Gianna Grace Gracie Grady Grandma Grandpa Grant Greg Hailey Hannah Harper Harrison Harry Hayden Hazel Heather Heidi Henry Holly Hope Hudson Hunter Ian Isaac Isabella Isaiah Isla Ivan Jack Jackie Jackson Jacob Jada Jade Jaden Jake James Jamie Jan Jane Janet Jared Jasmine Jason Jax Jay Jeff Jen Jenna Jennifer Jenny Jeremiah Jeremy Jerry Jesse Jessica Jill Jim Jimmy Joan Joe Joel John Johnny Jon Jonah Jonathan Jordan Jose Joseph Josh Joshua Josie Joy Juan Judy Julia Julian Julie Justin Kaitlyn Karen Kate Katelyn Katherine Kathy Katie Kayla Kaylee Keith Kelly Kelsey Ken Kendall Kennedy Kenny Kevin Kim Kinsley Kira Kristen Kyle Kylie Landon Laura Lauren Layla Leah Leo Leslie Levi Lexi Liam Lillian Lily Lincoln Linda Lindsay Lisa Logan Lori Lucas Lucy Luis Luke Luna Lydia Mackenzie Macy Maddie Madeline Madison Makayla Marcus Margaret Maria Mark Mary Mason Matt Matthew Maverick Max Maya Megan Melanie Melissa Mia Michael Michelle Miguel Mike Miles Mila Miranda Molly Mom Monica Morgan Naomi Natalie Nate Nathan Nathaniel Nicholas Nick Nicole Noah Nolan Nora Olivia Oliver Oscar Owen Paige Pam Parker Pat Patricia Patrick Paul Payton Penelope Peter Phil Piper Quinn Rachel Randy Ray Rebecca Reese Remy Riley Rob Robert Rose Ross Ruby Russell Ruth Ryan Ryder Sadie Sam Samantha Samuel Sandra Sara Sarah Savannah Sawyer Scarlett Scott Sean Sebastian Seth Shannon Sharon Shawn Shelby Sierra Silas Skylar Sofia Sophia Sophie Spencer Stella Stephanie Stephen Steve Steven Sue Summer Susan Sydney Tanner Tara Taylor Ted Teresa Terry Thomas Tim Timothy Tina Todd Tom Tony Travis Trevor Trey Tristan Troy Tucker Tyler Valerie Vanessa Vicky Victoria Violet Walker Wendy Wesley Will William Willow Wyatt Xavier Zach Zachary Zoe'''.split()
def name(n): return [f'{n}, you’re up.', f'{n} is in the lead.']
