import React from 'react';
import { StyleSheet, View, Text } from 'react-native';
import Markdown, { ASTNode } from 'react-native-markdown-display';
import SinagDiagram from './SinagDiagram';

export default function MarkdownRenderer({ content }: { content: string }) {
  
  const rules = {
    fence: (node: ASTNode, children: React.ReactNode[], parent: ASTNode[], styles: any) => {
      const language = ((node as any).sourceInfo || node.attributes?.info || '').trim().toLowerCase();
      const rawContent = (node.content || '').trim();
      if (language === 'svg' || language === 'xml' || rawContent.startsWith('<svg')) {
        return (
          <SinagDiagram 
            key={node.key} 
            type="svg" 
            data={rawContent} 
            altText="Interactive math visual aid — tap to enlarge" 
          />
        );
      }
      
      // Default fallback for other code blocks
      return (
        <View key={node.key} style={styles.code_block}>
          <Text style={{ fontFamily: 'monospace', color: '#3F2B32' }}>
            {node.content}
          </Text>
        </View>
      );
    }
  };

  return (
    <View style={styles.container}>
      <Markdown style={markdownStyles as any} rules={rules}>
        {content}
      </Markdown>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 10,
  },
});

const markdownStyles = {
  body: {
    fontSize: 16,
    color: '#3F2B32',
    lineHeight: 26,
  },
  heading1: {
    fontSize: 24,
    fontWeight: '700',
    color: '#3F2B32',
    marginTop: 20,
    marginBottom: 10,
  },
  heading2: {
    fontSize: 20,
    fontWeight: '700',
    color: '#3F2B32',
    marginTop: 16,
    marginBottom: 8,
  },
  heading3: {
    fontSize: 18,
    fontWeight: '700',
    color: '#3F2B32',
    marginTop: 12,
    marginBottom: 6,
  },
  paragraph: {
    marginBottom: 16,
  },
  bullet_list: {
    marginBottom: 16,
  },
  ordered_list: {
    marginBottom: 16,
  },
  list_item: {
    marginBottom: 8,
    lineHeight: 24,
  },
  code_inline: {
    backgroundColor: '#F7EDDD',
    color: '#3F2B32',
    fontFamily: 'monospace',
    padding: 4,
    borderRadius: 4,
  },
  code_block: {
    backgroundColor: '#FFFEF9',
    color: '#3F2B32',
    fontFamily: 'monospace',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#EBDDCC',
    marginBottom: 16,
  },
  blockquote: {
    borderLeftWidth: 4,
    borderLeftColor: '#7A304A',
    backgroundColor: '#FFF8EA',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 16,
    borderRadius: 4,
  },
  hr: {
    backgroundColor: '#EBDDCC',
    height: 1,
    marginVertical: 16,
  },
  table: {
    borderWidth: 1,
    borderColor: '#EBDDCC',
    borderRadius: 8,
    marginBottom: 16,
    backgroundColor: '#FFFEF9',
    overflow: 'hidden',
  },
  thead: {
    backgroundColor: '#F7EDDD',
  },
  th: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontWeight: '700',
    color: '#3F2B32',
    borderBottomWidth: 1,
    borderColor: '#EBDDCC',
  },
  tr: {
    borderBottomWidth: 1,
    borderColor: '#F1E7D8',
  },
  td: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: '#3F2B32',
    lineHeight: 22,
  },
  em: {
    fontStyle: 'italic',
  },
  strong: {
    fontWeight: 'bold',
  },
};
